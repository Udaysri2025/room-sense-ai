import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

import { OfficialLogoCard } from './PWAInstallButton';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something interrupted your session. Please reload to continue.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access issue (${parsed.operationType || 'operation'}): ${parsed.error}`;
        }
      } catch {
        if (this.state.message) {
          friendly = this.state.message;
        }
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] dark:bg-[#070B14] p-6">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] p-8 text-center">
            <div className="mb-4 flex justify-center">
              <OfficialLogoCard className="w-16 h-16" />
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-semibold text-[#080E20] dark:text-white mb-2">
              Session Recovery
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              {friendly}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
