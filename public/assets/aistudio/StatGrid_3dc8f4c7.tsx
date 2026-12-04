import React from 'react';

export interface StatCardItem {
  label: string;
  value: string;
  detail: string;
  emphasis?: 'default' | 'navy' | 'crimson' | 'emerald' | 'amber';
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
