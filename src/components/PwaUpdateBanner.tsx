import React, { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, WifiOff, X } from 'lucide-react';

/**
 * PwaUpdateBanner — दुई काम गर्छ:
 * 1. नयाँ Service Worker available भएपछि "अपडेट गर्नुहोस्" बार देखाउँछ।
 * 2. अनलाइन/अफलाइन अवस्था indicator देखाउँछ।
 */
export const PwaUpdateBanner: React.FC = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r: ServiceWorkerRegistration | undefined) {
      // हरेक ६० सेकेन्डमा नयाँ SW update खोज्छ
      if (r) {
        setInterval(() => r.update(), 60_000);
      }
    },
  });

  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [showOfflineBadge, setShowOfflineBadge] = useState(!navigator.onLine);

  useEffect(() => {
    const goOnline = () => {
      setIsOffline(false);
      setShowOfflineBadge(false);
    };
    const goOffline = () => {
      setIsOffline(true);
      setShowOfflineBadge(true);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return (
    <>
      {/* नयाँ अपडेट बार */}
      {needRefresh && (
        <div
          role="alert"
          className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 bg-[#1e3a8a] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg border border-blue-700 max-w-sm w-[calc(100vw-2rem)]"
        >
          <RefreshCw className="w-4 h-4 shrink-0 text-amber-300" />
          <span className="flex-1">नयाँ संस्करण उपलब्ध छ।</span>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="shrink-0 px-3 py-1 bg-white text-[#1e3a8a] rounded-lg font-semibold hover:bg-blue-50 transition-colors"
          >
            अपडेट गर्नुहोस्
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="बन्द गर्नुहोस्"
            className="shrink-0 p-1 rounded-lg hover:bg-white/20 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* अफलाइन badge */}
      {showOfflineBadge && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 lg:top-4 right-4 z-[100] flex items-center gap-2 bg-amber-600 text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-md"
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>अफलाइन — cache डाटा देखिँदैछ</span>
          <button
            type="button"
            onClick={() => setShowOfflineBadge(false)}
            aria-label="बन्द"
            className="ml-1 p-0.5 rounded hover:bg-white/20"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </>
  );
};
