import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OFFICIAL_LOGO_URL = '/assets/aistudio/RoomSense_AI_Smart_Home_Logo_5623f7b4.png';

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <span
    className={`inline-flex items-center justify-center rounded-xl bg-white border border-slate-200/85 dark:border-white/15 shadow-sm overflow-hidden shrink-0 p-0.5 ${className}`}
  >
    <img
      src={OFFICIAL_LOGO_URL}
      alt="RoomSense AI Official Logo"
      className="w-full h-full object-contain scale-[1.12]"
    />
  </span>
);

export const OfficialLogoCard: React.FC<{ className?: string }> = ({ className = 'w-20 h-20' }) => (
  <div
    className={`inline-flex items-center justify-center rounded-2xl bg-white border border-slate-200/90 dark:border-white/15 shadow-md shadow-[#2563EB]/10 overflow-hidden shrink-0 p-1.5 ${className}`}
  >
    <img
      src={OFFICIAL_LOGO_URL}
      alt="RoomSense AI"
      className="w-full h-full object-contain"
    />
  </div>
);

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-xl border border-[#2563EB]/25 bg-gradient-to-r from-[#6D28D9]/10 via-[#2563EB]/10 to-[#06B6D4]/10 dark:from-[#7C3AED]/20 dark:via-[#2563EB]/20 dark:to-[#06B6D4]/20 text-[#4F46E5] dark:text-[#67E8F9] hover:border-[#2563EB]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-4 py-2 text-sm font-medium'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-[#080E20] dark:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-4 py-2 text-sm font-medium'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0 text-[#2563EB]" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/65 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] p-6">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <BrandMark className="w-8 h-8" />
                  <h3 className="text-base font-semibold text-[#080E20] dark:text-white">
                    Install RoomSense on iOS
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-400 list-decimal list-inside">
                <li>Tap the Share icon in your Safari toolbar.</li>
                <li>Scroll down and choose Add to Home Screen.</li>
                <li>Tap Add to launch RoomSense AI like a native app.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl roomsense-gradient-bg text-white py-2.5 text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#080E20] dark:bg-[#0F1624] border border-[#06B6D4]/40 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-[#06B6D4]" />
      <span>Offline mode · Cached rooms &amp; tasks remain available</span>
    </div>
  );
};
