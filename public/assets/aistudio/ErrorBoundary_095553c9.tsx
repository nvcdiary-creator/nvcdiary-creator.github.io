import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'अप्रत्याशित प्राविधिक त्रुटि देखा पर्यो।',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          if (parsed.error.toLowerCase().includes('quota exceeded')) {
            friendlyMsg =
              'दैनिक डेटाबेस कोटा समाप्त भएको छ। कृपया भोलि पुनः प्रयास गर्नुहोस् वा परियोजना योजना स्तरोन्नति गर्नुहोस्।';
          } else if (parsed.error.toLowerCase().includes('permission')) {
            friendlyMsg = `सुरक्षा अनुमति अस्वीकृत (${parsed.operationType} · ${parsed.path ?? 'firestore'})। कृपया आफ्नो खाता विवरण र भूमिका जाँच गर्नुहोस्।`;
          } else {
            friendlyMsg = parsed.error;
          }
        }
      } catch {
        // Keep original message if not JSON
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-slate-900">
                  डायरीमा त्रुटि देखियो
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed break-words">
                  {friendlyMsg}
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    पुनः लोड गर्नुहोस्
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
