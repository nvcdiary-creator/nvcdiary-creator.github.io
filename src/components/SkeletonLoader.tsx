import React from 'react';

interface SkeletonProps {
  className?: string;
}

/** एकल skeleton bar */
export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div className={`animate-pulse rounded bg-slate-100 ${className}`} />
);

/** StatGrid को लागि ४-box skeleton */
export const StatGridSkeleton: React.FC = () => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
    {[1, 2, 3, 4].map((n) => (
      <div key={n} className="rounded-xl border border-slate-100 p-4 space-y-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-2 w-full" />
      </div>
    ))}
  </div>
);

/** Table skeleton — n rows */
export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 4,
  cols = 5,
}) => (
  <div className="rounded-xl border border-slate-100 overflow-hidden">
    {/* header */}
    <div className="flex gap-4 px-5 py-3 bg-slate-50 border-b border-slate-100">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={i} className="h-3 flex-1" />
      ))}
    </div>
    {/* rows */}
    {Array.from({ length: rows }).map((_, r) => (
      <div
        key={r}
        className="flex gap-4 px-5 py-3.5 border-b border-slate-100 last:border-0"
      >
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton
            key={c}
            className={`h-3 ${c === 0 ? 'flex-[2]' : 'flex-1'}`}
          />
        ))}
      </div>
    ))}
  </div>
);

/** Card list skeleton */
export const CardListSkeleton: React.FC<{ items?: number }> = ({ items = 3 }) => (
  <div className="space-y-3">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="rounded-xl border border-slate-100 p-4 space-y-2">
        <div className="flex justify-between gap-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    ))}
  </div>
);

/** Dashboard skeleton — stats + chart + table */
export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6">
    <StatGridSkeleton />
    <div className="rounded-xl border border-slate-100 p-5 space-y-3">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-48 w-full" />
    </div>
    <TableSkeleton rows={5} />
  </div>
);
