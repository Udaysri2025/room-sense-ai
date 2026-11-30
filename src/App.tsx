import React, { useEffect, useState } from 'react';
import {
  Brain,
  Camera,
  CheckSquare,
  DoorOpen,
  Home,
  LineChart,
  Moon,
  Settings,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnalysisView } from './components/AnalysisView';
import { AuthModal } from './components/AuthModal';
import { DashboardView } from './components/DashboardView';
import { LandingPage } from './components/LandingPage';
import { BrandMark, OfficialLogoCard, OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProgressView } from './components/ProgressView';
import { RoomMemoryView } from './components/RoomMemoryView';
import { RoomsView } from './components/RoomsView';
import { ScannerView } from './components/ScannerView';
import { SettingsView } from './components/SettingsView';
import { TasksView } from './components/TasksView';
import { useAuth } from './hooks/useAuth';
import { useRoomSenseData } from './hooks/useRoomSenseData';

type AppTab =
  | 'home'
  | 'scan'
  | 'rooms'
  | 'memory'
  | 'tasks'
  | 'progress'
  | 'settings'
  | 'analysis';

const TAB_TITLES: Record<AppTab, string> = {
  home: 'Dashboard',
  scan: 'Live Room Vision',
  rooms: 'My Rooms',
  memory: 'Room Memory',
  tasks: 'Cleaning Tasks',
  progress: 'Progress & History',
  settings: 'Settings & Privacy',
  analysis: 'Room Analysis',
};

export default function App() {
  const { user, profile, authReady, theme, setTheme } = useAuth();
  const { tasks } = useRoomSenseData();

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [scanRoomId, setScanRoomId] = useState<string | null>(null);
  const [memoryRoomId, setMemoryRoomId] = useState<string | null>(null);
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [ephemeralPreviewUrl, setEphemeralPreviewUrl] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [pendingScanAfterAuth, setPendingScanAfterAuth] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthenticated = Boolean(user && user.emailVerified);
  const pendingTaskCount = tasks.filter((t) => t.status === 'pending').length;

  useEffect(() => {
    if (user && !user.emailVerified) {
      setAuthModalOpen(true);
    }
    if (isAuthenticated && pendingScanAfterAuth) {
      setPendingScanAfterAuth(false);
      setActiveTab('scan');
    }
  }, [user, isAuthenticated, pendingScanAfterAuth]);

  const handleStartScan = (roomId?: string) => {
    if (!isAuthenticated) {
      setPendingScanAfterAuth(true);
      setAuthModalMode('signup');
      setAuthModalOpen(true);
      return;
    }
    setScanRoomId(roomId ?? null);
    setActiveTab('scan');
    setMobileMenuOpen(false);
  };

  const handleOpenScan = (scanId: string, previewUrl?: string) => {
    setActiveScanId(scanId);
    setEphemeralPreviewUrl(previewUrl ?? null);
    setActiveTab('analysis');
    setMobileMenuOpen(false);
  };

  const handleOpenMemory = (roomId?: string) => {
    setMemoryRoomId(roomId ?? null);
    setActiveTab('memory');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] dark:bg-[#070B14] p-6">
        <div className="flex flex-col items-center gap-3 text-sm font-medium text-slate-500 dark:text-slate-400">
          <OfficialLogoCard className="w-20 h-20" />
          <div className="text-center">
            <div className="text-base font-bold text-[#080E20] dark:text-white">
              RoomSense <span className="roomsense-gradient-text">AI</span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Preparing your workspace...
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LandingPage
          onStartScanning={() => handleStartScan()}
          onOpenAuth={(mode = 'login') => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
        />
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialMode={authModalMode}
        />
        <OfflineIndicator />
      </>
    );
  }

  const desktopNavItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'scan', label: 'Scan Room', icon: Camera },
    { id: 'rooms', label: 'My Rooms', icon: DoorOpen },
    { id: 'memory', label: 'Room Memory', icon: Brain },
    { id: 'tasks', label: 'Cleaning Tasks', icon: CheckSquare, badge: pendingTaskCount },
    { id: 'progress', label: 'Progress & History', icon: LineChart },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="h-[100dvh] md:h-auto md:min-h-screen w-full max-w-full overflow-hidden md:overflow-visible bg-[#F5F7FB] dark:bg-[#070B14] text-[#080E20] dark:text-[#F8FAFC] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-68 shrink-0 flex-col justify-between border-r border-slate-200/85 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] sticky top-0 h-screen p-5">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="w-full flex items-center gap-3 text-left cursor-pointer group"
          >
            <OfficialLogoCard className="w-11 h-11" />
            <div>
              <div className="text-base font-bold tracking-tight text-[#080E20] dark:text-white leading-tight">
                RoomSense <span className="roomsense-gradient-text">AI</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Smart Room Vision
              </div>
              <div className="mt-1 h-0.5 w-14 rounded-full roomsense-arc-line opacity-80 group-hover:w-20 transition-all" />
            </div>
          </button>

          <nav className="space-y-1">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'scan') {
                      handleStartScan();
                    } else {
                      setActiveTab(item.id);
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#6D28D9]/12 via-[#2563EB]/12 to-[#06B6D4]/10 dark:from-[#7C3AED]/22 dark:via-[#2563EB]/20 dark:to-[#06B6D4]/15 text-[#4F46E5] dark:text-[#67E8F9] border border-[#2563EB]/20'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161F33] hover:text-[#080E20] dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="font-mono-tabular text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-200/85 dark:border-[#1E293B]">
          <PWAInstallButton compact />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <div className="w-8 h-8 rounded-full roomsense-gradient-bg text-white flex items-center justify-center text-xs font-bold shrink-0">
                {(profile?.displayName || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{profile?.displayName || 'Account'}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{profile?.email}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden md:overflow-visible">
        {/* Compact Mobile & Desktop Top Bar (<= 54px on mobile to respect 15% sticky cap) */}
        <header className="shrink-0 md:sticky md:top-0 z-30 h-[52px] md:h-16 bg-white/92 dark:bg-[#0F1624]/92 backdrop-blur-md border-b border-slate-200/85 dark:border-[#1E293B] px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="w-7 h-7 md:hidden" />
            <span className="text-sm md:text-base font-semibold truncate text-[#080E20] dark:text-white">
              {TAB_TITLES[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="md:hidden">
              <button
                type="button"
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                aria-label="Toggle theme"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>
            {activeTab !== 'scan' && (
              <button
                type="button"
                onClick={() => handleStartScan()}
                className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan My Room</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-4 md:p-8 pb-6 md:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab + (activeScanId || '')}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              {activeTab === 'home' && (
                <DashboardView
                  onStartScan={(roomId) => handleStartScan(roomId)}
                  onOpenRooms={() => setActiveTab('rooms')}
                  onOpenMemory={() => handleOpenMemory()}
                  onOpenTasks={() => setActiveTab('tasks')}
                  onOpenScan={(scanId) => handleOpenScan(scanId)}
                  onOpenProgress={() => setActiveTab('progress')}
                />
              )}

              {activeTab === 'scan' && (
                <ScannerView
                  initialRoomId={scanRoomId}
                  onScanComplete={(scanId, previewUrl) => handleOpenScan(scanId, previewUrl)}
                  onCancel={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'analysis' && activeScanId && (
                <AnalysisView
                  scanId={activeScanId}
                  ephemeralImageUrl={ephemeralPreviewUrl}
                  onBack={() => setActiveTab('home')}
                  onRescanRoom={(roomId) => handleStartScan(roomId)}
                  onOpenMemory={(roomId) => handleOpenMemory(roomId)}
                />
              )}

              {activeTab === 'rooms' && (
                <RoomsView
                  onStartScan={(roomId) => handleStartScan(roomId)}
                  onOpenMemory={(roomId) => handleOpenMemory(roomId)}
                  onOpenScan={(scanId) => handleOpenScan(scanId)}
                />
              )}

              {activeTab === 'memory' && <RoomMemoryView initialRoomId={memoryRoomId} />}

              {activeTab === 'tasks' && <TasksView onOpenScan={(scanId) => handleOpenScan(scanId)} />}

              {activeTab === 'progress' && (
                <ProgressView onOpenScan={(scanId) => handleOpenScan(scanId)} />
              )}

              {activeTab === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation (Locked at bottom of 100dvh flex shell — zero movement during scroll) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden shrink-0 relative z-40 w-full min-h-[64px] pb-safe bg-white/95 dark:bg-[#0F1624]/95 backdrop-blur-md border-t border-slate-200/85 dark:border-[#1E293B] grid grid-cols-5 items-center px-1"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('home');
            setMobileMenuOpen(false);
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'home' ? 'text-[#2563EB] dark:text-[#38BDF8]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('rooms');
            setMobileMenuOpen(false);
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'rooms' ? 'text-[#2563EB] dark:text-[#38BDF8]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <DoorOpen className="w-5 h-5" />
          <span className="text-[10px] font-medium">My Rooms</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => handleStartScan()}
            aria-label="Scan Room"
            className="w-12 h-12 -mt-4 rounded-2xl roomsense-gradient-bg text-white shadow-lg shadow-[#2563EB]/30 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <Camera className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('tasks');
            setMobileMenuOpen(false);
          }}
          className={`min-h-[44px] relative flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'tasks' ? 'text-[#2563EB] dark:text-[#38BDF8]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CheckSquare className="w-5 h-5" />
          <span className="text-[10px] font-medium">Tasks</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            ['memory', 'progress', 'settings'].includes(activeTab)
              ? 'text-[#2563EB] dark:text-[#38BDF8]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium">Profile</span>
        </button>
      </nav>

      {/* Mobile Profile & Tools Action Sheet */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-[#070B14]/60 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#0F1624] border-t border-slate-200 dark:border-[#1E293B] p-5 pb-8 space-y-2"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-[#1E293B] mx-auto mb-4" />
            <div className="flex items-center gap-3 px-2 pb-3 border-b border-slate-100 dark:border-[#1E293B]">
              <BrandMark className="w-9 h-9" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#080E20] dark:text-white truncate">
                  {profile?.displayName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile?.email}
                </div>
              </div>
            </div>
            {[
              { id: 'memory' as AppTab, label: 'Personalized Room Memory', icon: Brain },
              { id: 'progress' as AppTab, label: 'Progress & Before/After', icon: LineChart },
              { id: 'settings' as AppTab, label: 'Settings & Privacy', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
                >
                  <Icon className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <div className="pt-2">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
