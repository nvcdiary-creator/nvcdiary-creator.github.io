import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface StatCardItem {
  label: string;
  value: string;
  detail: string;
  emphasis?: 'default' | 'navy' | 'crimson' | 'emerald' | 'amber';
  onClick?: () => void;
  actionHint?: string;
}

interface StatGridProps {
  items: StatCardItem[];
}

const VALUE_COLOR_MAP: Record<NonNullable<StatCardItem['emphasis']>, string> = {
  default: 'text-slate-900',
  navy: 'text-[#1e3a8a]',
  crimson: 'text-[#dc2626]',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
};

export const StatGrid: React.FC<StatGridProps> = ({ items }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {items.map((item) => {
        const valColor = VALUE_COLOR_MAP[item.emphasis ?? 'default'];
        const interactive = Boolean(item.onClick);

        if (interactive) {
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="text-left bg-white border border-slate-200 hover:border-[#1e3a8a]/50 hover:bg-slate-50/70 rounded-xl p-5 flex flex-col justify-between transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1e3a8a] shrink-0 transition-colors" />
              </div>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${valColor}`}>
                {item.value}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 w-full">
                <p className="text-xs text-slate-500 tabular-nums truncate">{item.detail}</p>
                {item.actionHint && (
                  <span className="text-[11px] font-semibold text-[#1e3a8a] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
                    {item.actionHint}
                  </span>
                )}
              </div>
            </button>
          );
        }

        return (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${valColor}`}>
              {item.value}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">{item.detail}</p>
          </div>
        );
      })}
    </div>
  );
};
