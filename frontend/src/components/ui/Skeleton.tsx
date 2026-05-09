import React from 'react';

interface SkeletonProps {
  className?: string;
}

const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div
    className={`animate-pulse rounded-lg bg-gradient-to-r from-slate-800 via-slate-700/50 to-slate-800 bg-[length:200%_100%] ${className}`}
    style={{ animation: 'shimmer 1.5s ease-in-out infinite' }}
  />
);

export const SkeletonCard: React.FC = () => (
  <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700/50">
    <div className="flex items-center gap-4">
      <Skeleton className="w-12 h-12 rounded-lg" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-6 w-12" />
      </div>
    </div>
  </div>
);

export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
    <div className="p-4 border-b border-slate-700/50">
      <Skeleton className="h-4 w-48" />
    </div>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 p-4 border-b border-slate-700/30 last:border-0">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-32 flex-1" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-6 w-14 rounded-full" />
      </div>
    ))}
  </div>
);

export const SkeletonChart: React.FC = () => {
  const heights = [45, 70, 55, 85, 40, 65, 75, 50];
  return (
    <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700/50">
      <Skeleton className="h-4 w-40 mb-6" />
      <div className="flex items-end gap-3 h-60">
        {heights.map((h, i) => (
          <div key={i} className="flex-1" style={{ height: `${h}%` }}>
            <Skeleton className="w-full h-full rounded-t-lg" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default Skeleton;
