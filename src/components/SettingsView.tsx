import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  Download,
  LogOut,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { getSavedPrivacyMode, setSavedPrivacyMode } from '../ml/hybridOrchestrator';
import type { InferencePrivacyMode } from '../ml/types';
import { useAuth } from '../hooks/useAuth';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { BrandMark, PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    profile,
    theme,
    setTheme,
    updateUserSettings,
    logout,
    deleteCurrentUserAccount,
  } = useAuth();
  const { rooms, preferences, scans, tasks, deleteAllUserData, deleteScan } = useRoomSenseData();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [cameraStatus, setCameraStatus] = useState<string>('Not checked');
  const [saving, setSaving] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [privacyMode, setPrivacyMode] = useState<InferencePrivacyMode>(() => getSavedPrivacyMode());

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    await updateUserSettings({ displayName });
    setSaving(false);
    setNotice('Profile name updated.');
  };

  const checkCameraPermission = async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        setCameraStatus(res.state);
        return;
      }
      setCameraStatus('Controlled by browser prompt on scan');
    } catch {
      setCameraStatus('Controlled by browser prompt on scan');
    }
  };

  const toggleNotifications = async () => {
    if (!profile?.notificationsEnabled && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setNotice('Notification permission was not granted in your browser.');
        return;
      }
    }
    await updateUserSettings({ notificationsEnabled: !profile?.notificationsEnabled });
  };

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      rooms,
      roomMemory: preferences,
      scans: scans.map(({ thumbnailDataUrl: _omit, ...rest }) => rest),
      tasks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roomsense-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearScanHistory = async () => {
    for (const s of scans) {
      await deleteScan(s.id);
    }
    setConfirmClearHistory(false);
    setNotice('Scan history cleared.');
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAllUserData();
      await deleteCurrentUserAccount();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Please sign in again recently before deleting your account.'
      );
      setConfirmDeleteAccount(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">Settings &amp; Privacy</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, theme, camera &amp; photo retention defaults, and personal data.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/20 p-3.5 text-xs font-medium text-[#2563EB] dark:text-[#67E8F9]">
          {notice}
        </div>
      )}

      {/* Profile */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-6 space-y-4">
        <div className="absolute top-0 inset-x-0 h-1 roomsense-arc-line" />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark className="w-10 h-10" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
                Account Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{profile?.email}</p>
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={100}
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Name'}
          </button>
        </form>
      </div>

      {/* Appearance & Language */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
          Appearance &amp; AI Preferences
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">Color Theme</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark workspace themes.
            </div>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0A101D] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                theme === 'light'
                  ? 'bg-white text-[#080E20] shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                theme === 'dark'
                  ? 'bg-[#161F33] text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">
              AI Recommendation Detail
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Controls how detailed scan observations and task explanations are.
            </div>
          </div>
          <select
            value={profile?.aiDetailLevel || 'balanced'}
            onChange={(e) =>
              updateUserSettings({
                aiDetailLevel: e.target.value as 'concise' | 'balanced' | 'detailed',
              })
            }
            className="w-full sm:w-auto max-w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          >
            <option value="concise">Concise</option>
            <option value="balanced">Balanced</option>
            <option value="detailed">Detailed</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">Language</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Interface preference
            </div>
          </div>
          <select
            value={profile?.language || 'en'}
            onChange={(e) => updateUserSettings({ language: e.target.value })}
            className="w-full sm:w-auto max-w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          >
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="de">Deutsch</option>
          </select>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">
              Room Scan Privacy Mode
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Choose Smart Hybrid insights or strictly Private On-Device analysis.
            </div>
          </div>
          <select
            value={privacyMode}
            onChange={(e) => {
              const next = e.target.value as InferencePrivacyMode;
              setPrivacyMode(next);
              setSavedPrivacyMode(next);
              setNotice(
                next === 'local-only'
                  ? 'Private On-Device mode enabled. Photos never leave your device.'
                  : 'Smart Hybrid analysis mode enabled.'
              );
            }}
            className="w-full sm:w-auto max-w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          >
            <option value="hybrid">Smart Hybrid (Recommended)</option>
            <option value="local-only">Private On-Device Only</option>
          </select>
        </div>
      </div>

      {/* Privacy, Camera & Notifications */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
          Privacy, Camera &amp; Notifications
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div className="min-w-0">
            <div className="text-sm font-medium text-[#080E20] dark:text-white">
              Default to Saving Scan Photos
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              You can still override this before every individual scan.
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile?.autoSavePhotos ?? true}
            onChange={(e) => updateUserSettings({ autoSavePhotos: e.target.checked })}
            className="w-4 h-4 rounded accent-[#2563EB] shrink-0"
          />
        </label>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">
              Camera Permission Status
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Current status: <span className="font-mono-tabular">{cameraStatus}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={checkCameraPermission}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] self-start sm:self-auto cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8]" />
            <span>Check Camera</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#080E20] dark:text-white">
              Cleaning Reminder Notifications
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Optional browser notifications for scheduled tidying reminders.
            </div>
          </div>
          <button
            type="button"
            onClick={toggleNotifications}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium self-start sm:self-auto cursor-pointer transition-colors ${
              profile?.notificationsEnabled
                ? 'border-[#06B6D4]/50 bg-[#06B6D4]/10 text-cyan-700 dark:text-[#22D3EE]'
                : 'border-slate-200 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#161F33]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{profile?.notificationsEnabled ? 'Enabled' : 'Enable'}</span>
          </button>
        </div>
      </div>

      {/* Data Management & Danger Zone */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
          Data &amp; Account Controls
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Data (JSON)</span>
          </button>

          {confirmClearHistory ? (
            <button
              type="button"
              onClick={clearScanHistory}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer"
            >
              <span>Confirm Clear All Scans ({scans.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearHistory(true)}
              disabled={scans.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-amber-600 dark:text-[#F5B942] hover:bg-amber-50 dark:hover:bg-amber-500/10 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear Scan History</span>
            </button>
          )}

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>Permanently delete your RoomSense AI account and all saved rooms, memory rules, and scans.</span>
          </div>
          {confirmDeleteAccount ? (
            <button
              type="button"
              onClick={handleDeleteAccount}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Confirm Permanent Deletion
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(true)}
              className="px-4 py-2 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium shrink-0 cursor-pointer"
            >
              Delete Account
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
