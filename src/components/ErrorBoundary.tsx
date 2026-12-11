import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred in BusyDesk Accounting.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('BusyDesk ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error) {
          parsedMsg = `Database access error (${parsed.operationType} on ${parsed.path}): ${parsed.error}`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#E8EEF5] flex items-center justify-center p-6">
          <div className="w-full max-w-lg bg-white border border-slate-300 shadow-sm">
            <div className="bg-[#1B3A6B] text-white px-4 py-2.5 flex items-center justify-between">
              <span className="text-sm font-semibold">BusyDesk Accounting — Application Error</span>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">{parsedMsg}</p>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#1B3A6B] text-white hover:bg-[#152E56] transition-colors cursor-pointer"
                >
                  Reload Application
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
