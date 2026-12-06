import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { AppNotification, NavTab } from '../types';
import { formatBsDisplay } from '../utils/nepaliCalendar';

interface NotificationPanelProps {
  notifications: AppNotification[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
}

const TYPE_ICON: Record<AppNotification['type'], string> = {
  log_submitted: '📋',
  log_reviewed: '✅',
  complaint_submitted: '⚖️',
  complaint_reviewed: '✅',
  general: '🔔',
};

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  notifications,
  onClose,
  onMarkAllRead,
  onMarkRead,
  onNavigate,
}) => {
  const unread = notifications.filter((n) => !n.read).length;

  const handleItemClick = (n: AppNotification) => {
    onMarkRead(n.id);
    if (n.linkTab) {
      onNavigate(n.linkTab);
      onClose();
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="सूचनाहरू"
        className="fixed top-14 right-4 lg:top-14 lg:right-8 z-50 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#1e3a8a]" />
            <span className="text-sm font-semibold text-slate-900">सूचनाहरू</span>
            {unread > 0 && (
              <span className="min-w-[20px] h-5 flex items-center justify-center rounded-full bg-[#dc2626] text-white text-[10px] font-bold px-1">
                {unread}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {unread > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="flex items-center gap-1 text-[11px] text-[#1e3a8a] hover:text-blue-900 font-medium px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors"
                title="सबै पढिएको चिन्ह लगाउनुहोस्"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                सबै पढ्नुहोस्
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="बन्द गर्नुहोस्"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* List */}
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-slate-400">
              <Bell className="w-8 h-8 opacity-30" />
              <p className="text-xs">कुनै सूचना छैन</p>
            </div>
          ) : (
            notifications.slice(0, 50).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => handleItemClick(n)}
                className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex gap-3 items-start ${
                  !n.read ? 'bg-blue-50/40' : ''
                }`}
              >
                <span className="text-base mt-0.5 shrink-0">{TYPE_ICON[n.type]}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-xs font-semibold text-slate-900 leading-tight ${!n.read ? 'text-[#1e3a8a]' : ''}`}>
                      {n.title}
                    </p>
                    {!n.read && (
                      <span className="shrink-0 w-2 h-2 rounded-full bg-[#dc2626] mt-1" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
                    {n.body}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {n.senderName}
                    {n.createdAt
                      ? ` · ${formatBsDisplay(
                          new Date(n.createdAt.seconds * 1000)
                            .toISOString()
                            .slice(0, 10)
                        )}`
                      : ''}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
};
