import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Flame, Loader2, Trash2, TrendingUp } from 'lucide-react';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { formatTimestamp } from '../lib/imageUtils';
import {
  CompareScansResponse,
  DIMENSION_LABELS,
  DimensionKey,
} from '../types/roomSense';

interface ProgressViewProps {
  onOpenScan: (scanId: string) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({ onOpenScan }) => {
  const { rooms, scans, detectedObjects, tasks, progressRecords, deleteScanPhoto, deleteScan } =
    useRoomSenseData();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || 'all');
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  // Before-and-After Comparison Workbench state
  const [beforeScanId, setBeforeScanId] = useState<string>('');
  const [afterScanId, setAfterScanId] = useState<string>('');
  const [compareSlider, setCompareSlider] = useState<number>(50);
  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState<CompareScansResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const filteredScans = useMemo(
    () => (selectedRoomId === 'all' ? scans : scans.filter((s) => s.roomId === selectedRoomId)),
    [scans, selectedRoomId]
  );

  // Compute streak from distinct progress dates
  const streakDays = useMemo(() => {
    const uniqueDates = Array.from(new Set(progressRecords.map((p) => p.dateKey))).sort().reverse();
    if (uniqueDates.length === 0) return 0;
    let streak = 1;
    for (let i = 0; i < uniqueDates.length - 1; i++) {
      const d1 = new Date(uniqueDates[i]).getTime();
      const d2 = new Date(uniqueDates[i + 1]).getTime();
      if (Math.round((d1 - d2) / 86_400_000) <= 1) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }, [progressRecords]);

  // Frequently misplaced objects
  const frequentMisplaced = useMemo(() => {
    const counts = new Map<string, number>();
    detectedObjects
      .filter((o) => o.isMisplaced && o.userFeedback !== 'incorrect')
      .forEach((o) => {
        const key = o.name.trim();
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [detectedObjects]);

  // Most improved dimension between oldest and newest scan of selected scope
  const mostImprovedDimension = useMemo(() => {
    if (filteredScans.length < 2) return null;
    const newest = filteredScans[0];
    const oldest = filteredScans[filteredScans.length - 1];
    let bestKey: DimensionKey | null = null;
    let bestDiff = -Infinity;
    for (const k of Object.keys(DIMENSION_LABELS) as DimensionKey[]) {
      const dNew = newest.dimensionScores[k];
      const dOld = oldest.dimensionScores[k];
      if (dNew?.applicable && dOld?.applicable) {
        const diff = dNew.weightedScore - dOld.weightedScore;
        if (diff > bestDiff) {
          bestDiff = diff;
          bestKey = k;
        }
      }
    }
    if (!bestKey || bestDiff <= 0) return null;
    return { label: DIMENSION_LABELS[bestKey].label, diff: bestDiff };
  }, [filteredScans]);

  const chartSeries = useMemo(() => {
    const ordered = [...filteredScans].reverse();
    const limit = timeframe === 'daily' ? 7 : timeframe === 'weekly' ? 14 : 30;
    return ordered.slice(-limit);
  }, [filteredScans, timeframe]);

  const comparableScans = useMemo(() => {
    const targetRoomId = selectedRoomId === 'all' ? scans[0]?.roomId : selectedRoomId;
    return scans.filter((s) => s.roomId === targetRoomId);
  }, [scans, selectedRoomId]);

  const runComparison = async () => {
    const before = scans.find((s) => s.id === beforeScanId);
    const after = scans.find((s) => s.id === afterScanId);
    if (!before || !after) return;

    setComparing(true);
    setCompareError(null);
    try {
      const beforeMisplaced = detectedObjects
        .filter((o) => o.scanId === before.id && o.isMisplaced && o.userFeedback !== 'incorrect')
        .map((o) => o.name);
      const afterMisplaced = detectedObjects
        .filter((o) => o.scanId === after.id && o.isMisplaced && o.userFeedback !== 'incorrect')
        .map((o) => o.name);
      const afterAll = detectedObjects
        .filter((o) => o.scanId === after.id)
        .map((o) => o.name);

      const res = await fetch('/api/compare-scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: before.roomName,
          beforeScan: {
            overallScore: before.overallScore,
            cleanlinessScore: before.cleanlinessScore,
            organizationScore: before.organizationScore,
            summary: before.summary,
            misplacedObjects: beforeMisplaced,
            imageBase64: before.thumbnailDataUrl,
          },
          afterScan: {
            overallScore: after.overallScore,
            cleanlinessScore: after.cleanlinessScore,
            organizationScore: after.organizationScore,
            summary: after.summary,
            misplacedObjects: afterMisplaced,
            remainingObjects: afterAll,
            imageBase64: after.thumbnailDataUrl,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Comparison failed.');
      setCompareResult(json as CompareScansResponse);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Unable to compare scans.');
    } finally {
      setComparing(false);
    }
  };

  const beforeScanObj = scans.find((s) => s.id === beforeScanId);
  const afterScanObj = scans.find((s) => s.id === afterScanId);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">
            Progress &amp; Scan History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track cleanliness vs. organization trends, review past scans, and verify before-and-after improvements.
          </p>
        </div>

        <select
          value={selectedRoomId}
          onChange={(e) => {
            setSelectedRoomId(e.target.value);
            setCompareResult(null);
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-xs font-medium self-start focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
        >
          <option value="all">All Rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {/* Progress Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[#F5B942] shrink-0" />
            <span>Active Streak</span>
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono-tabular text-[#080E20] dark:text-white">
            {streakDays} {streakDays === 1 ? 'day' : 'days'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tasks Completed</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono-tabular text-[#06B6D4] dark:text-[#22D3EE]">
            {tasks.filter((t) => t.status === 'completed').length}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Most Improved Area</div>
          <div className="mt-1.5 text-sm sm:text-base font-semibold truncate text-[#080E20] dark:text-white">
            {mostImprovedDimension ? `${mostImprovedDimension.label} (+${mostImprovedDimension.diff})` : 'Needs 2+ scans'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Top Misplaced Item</div>
          <div className="mt-1.5 text-sm sm:text-base font-semibold truncate text-[#080E20] dark:text-white">
            {frequentMisplaced[0] ? `${frequentMisplaced[0][0]} (${frequentMisplaced[0][1]}×)` : 'None yet'}
          </div>
        </div>
      </div>

      {/* Score Trajectory Chart */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2 text-[#080E20] dark:text-white">
              <TrendingUp className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8] shrink-0" />
              <span>Cleanliness vs. Organization Trend</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aqua-Mint: Visible Cleanliness · Violet-Blue: Organization
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D]">
            {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                  timeframe === tf
                    ? 'bg-white dark:bg-[#161F33] text-[#080E20] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        {chartSeries.length >= 2 ? (
          <div className="w-full overflow-hidden">
            <svg viewBox="0 0 640 200" className="w-full h-44 sm:h-52">
              <defs>
                <linearGradient id="cleanTrendGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#06B6D4" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
                <linearGradient id="orgTrendGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#7C3AED" />
                  <stop offset="100%" stopColor="#2563EB" />
                </linearGradient>
              </defs>
              {[25, 50, 75, 100].map((v) => {
                const y = 175 - (v / 100) * 150;
                return (
                  <g key={v}>
                    <line x1="36" y1={y} x2="625" y2={y} stroke="currentColor" strokeOpacity="0.08" />
                    <text x="6" y={y + 4} fontSize="10" fill="#64748B">
                      {v}
                    </text>
                  </g>
                );
              })}

              {/* Cleanliness polyline */}
              <polyline
                fill="none"
                stroke="url(#cleanTrendGrad)"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartSeries
                  .map((s, idx) => {
                    const x = 44 + (idx / Math.max(1, chartSeries.length - 1)) * 570;
                    const y = 175 - (s.cleanlinessScore / 100) * 150;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />

              {/* Organization polyline */}
              <polyline
                fill="none"
                stroke="url(#orgTrendGrad)"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartSeries
                  .map((s, idx) => {
                    const x = 44 + (idx / Math.max(1, chartSeries.length - 1)) * 570;
                    const y = 175 - (s.organizationScore / 100) * 150;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />

              {chartSeries.map((s, idx) => {
                const x = 44 + (idx / Math.max(1, chartSeries.length - 1)) * 570;
                const yc = 175 - (s.cleanlinessScore / 100) * 150;
                const yo = 175 - (s.organizationScore / 100) * 150;
                return (
                  <g key={s.id}>
                    <circle cx={x} cy={yc} r="3.5" fill="#06B6D4" />
                    <circle cx={x} cy={yo} r="3.5" fill="#2563EB" />
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Capture at least 2 scans to visualize cleanliness and organization progress curves.
          </div>
        )}
      </div>

      {/* Before-and-After Comparison Workbench */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2 text-[#080E20] dark:text-white">
            <ArrowLeftRight className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
            <span>Before &amp; After Intelligence</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compare two real scans of the same room to measure score deltas and verified object relocations.
          </p>
        </div>

        {comparableScans.length >= 2 ? (
          <>
            <div className="grid sm:grid-cols-3 gap-3 items-end">
              <div className="min-w-0">
                <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                  Before Scan (Earlier)
                </label>
                <select
                  value={beforeScanId}
                  onChange={(e) => setBeforeScanId(e.target.value)}
                  className="w-full max-w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="">Select initial scan</option>
                  {comparableScans.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roomName} · {formatTimestamp(s.createdAt)} ({s.overallScore}/100)
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                  After Scan (Recent)
                </label>
                <select
                  value={afterScanId}
                  onChange={(e) => setAfterScanId(e.target.value)}
                  className="w-full max-w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="">Select updated scan</option>
                  {comparableScans.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roomName} · {formatTimestamp(s.createdAt)} ({s.overallScore}/100)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!beforeScanId || !afterScanId || beforeScanId === afterScanId || comparing}
                onClick={runComparison}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer disabled:opacity-50"
              >
                {comparing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowLeftRight className="w-4 h-4" />}
                <span>{comparing ? 'Comparing...' : 'Compare Scans'}</span>
              </button>
            </div>

            {compareError && <p className="text-xs text-red-500">{compareError}</p>}

            {compareResult && (
              <div className="pt-4 border-t border-slate-200 dark:border-[#1E293B] space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3">
                    <div className="text-slate-500 dark:text-slate-400">Score Change</div>
                    <div className="text-lg font-bold font-mono-tabular text-[#06B6D4] dark:text-[#22D3EE]">
                      {compareResult.overallDelta >= 0 ? `+${compareResult.overallDelta}` : compareResult.overallDelta} pts
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3">
                    <div className="text-slate-500 dark:text-slate-400">Cleanliness Delta</div>
                    <div className="text-lg font-bold font-mono-tabular text-[#080E20] dark:text-white">
                      {compareResult.cleanlinessDelta >= 0 ? `+${compareResult.cleanlinessDelta}` : compareResult.cleanlinessDelta}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3">
                    <div className="text-slate-500 dark:text-slate-400">Organization Delta</div>
                    <div className="text-lg font-bold font-mono-tabular text-[#080E20] dark:text-white">
                      {compareResult.organizationDelta >= 0 ? `+${compareResult.organizationDelta}` : compareResult.organizationDelta}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3">
                    <div className="text-slate-500 dark:text-slate-400">Improvement</div>
                    <div className="text-lg font-bold font-mono-tabular roomsense-gradient-text">
                      {compareResult.improvementPercentage}%
                    </div>
                  </div>
                </div>

                {beforeScanObj?.thumbnailDataUrl && afterScanObj?.thumbnailDataUrl && (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E293B] aspect-[4/3] max-w-2xl select-none">
                    <img
                      src={afterScanObj.thumbnailDataUrl}
                      alt="After cleaning scan"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - compareSlider}% 0 0)` }}
                    >
                      <img
                        src={beforeScanObj.thumbnailDataUrl}
                        alt="Before cleaning scan"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none"
                      style={{ left: `${compareSlider}%` }}
                    />
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={compareSlider}
                      onChange={(e) => setCompareSlider(Number(e.target.value))}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </div>
                )}

                <p className="text-sm text-[#080E20] dark:text-slate-200">
                  {compareResult.comparisonSummary}
                </p>
                {compareResult.perspectiveWarning && (
                  <p className="text-xs text-amber-600 dark:text-[#F5B942]">
                    Note: {compareResult.perspectiveWarning}
                  </p>
                )}

                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3.5">
                    <div className="font-semibold text-cyan-700 dark:text-[#22D3EE] mb-1">
                      Relocated / Cleared
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {compareResult.relocatedItems.length > 0
                        ? compareResult.relocatedItems.join(', ')
                        : 'No relocated items detected between these scans.'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] p-3.5">
                    <div className="font-semibold text-amber-600 dark:text-[#F5B942] mb-1">
                      Remaining Items
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {compareResult.remainingIssues.length > 0
                        ? compareResult.remainingIssues.join(', ')
                        : 'No remaining misplaced items identified.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Capture at least 2 scans of a room (before and after tidying) to run visual comparisons.
          </p>
        )}
      </div>

      {/* Frequently Misplaced & Full Scan History */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
            Frequently Misplaced
          </h2>
          {frequentMisplaced.length > 0 ? (
            <ul className="space-y-2.5 text-sm">
              {frequentMisplaced.map(([name, count]) => (
                <li key={name} className="flex items-center justify-between gap-2">
                  <span className="text-[#080E20] dark:text-slate-200 truncate">{name}</span>
                  <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {count} {count === 1 ? 'time' : 'times'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Repeated misplaced belongings will appear here across scans.
            </p>
          )}
        </div>

        <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200/90 dark:border-[#1E293B] text-base font-semibold text-[#080E20] dark:text-white">
            Scan History ({filteredScans.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {filteredScans.map((scan) => (
              <div
                key={scan.id}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-2.5 sm:gap-4 hover:bg-[#F5F7FB]/60 dark:hover:bg-[#161F33]/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenScan(scan.id)}
                  className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                >
                  {scan.thumbnailDataUrl ? (
                    <img
                      src={scan.thumbnailDataUrl}
                      alt={scan.roomName}
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-[#1E293B]"
                    />
                  ) : (
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] flex items-center justify-center text-xs font-mono-tabular font-bold shrink-0 text-[#080E20] dark:text-white">
                      {scan.overallScore}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate text-[#080E20] dark:text-white">
                      {scan.roomName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatTimestamp(scan.createdAt)} · Clean {scan.cleanlinessScore} · Org {scan.organizationScore}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {scan.photoSaved && (
                    <button
                      type="button"
                      onClick={() => deleteScanPhoto(scan.id)}
                      className="px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteScan(scan.id)}
                    aria-label="Delete scan record"
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {filteredScans.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No scans recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
