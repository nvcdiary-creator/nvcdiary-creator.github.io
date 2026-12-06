import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';

interface DrillDownDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  kicker?: string;
  backLabel?: string;
  onBack?: () => void;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const DrillDownDrawer: React.FC<DrillDownDrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  kicker,
  backLabel,
  onBack,
  headerActions,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <aside
        className="w-full max-w-3xl h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="h-1 bg-[#1e3a8a] w-full shrink-0" />
        <header className="px-5 py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {(onBack || kicker) && (
                <div className="flex flex-wrap items-center gap-2 mb-1 text-xs text-slate-500">
                  {onBack && (
                    <button
                      type="button"
                      onClick={onBack}
                      className="inline-flex items-center gap-1 font-semibold text-[#1e3a8a] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{backLabel || 'पछाडि फर्कनुहोस्'}</span>
                    </button>
                  )}
                  {onBack && kicker && <span aria-hidden="true">·</span>}
                  {kicker && <span className="truncate">{kicker}</span>}
                </div>
              )}
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums truncate">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <button
                type="button"
                onClick={onClose}
                aria-label="बन्द गर्नुहोस्"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/60">
          {children}
        </div>
      </aside>
    </div>,
    document.body
  );
};
