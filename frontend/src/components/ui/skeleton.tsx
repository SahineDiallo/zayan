import { cn } from '@/src/lib/utils';

// Base shimmer block. Deliberately not `bg-muted` (a shadcn-default class
// this project's globals.css never defines — every existing skeleton that
// used it was rendering an invisible placeholder) — real hex tokens instead,
// matching the placeholder-background convention already used for image
// containers (`bg-[var(--surface-alt,#f8f8f8)]`) elsewhere in this codebase.
export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn('animate-pulse rounded bg-[var(--surface-alt,#eeeeee)]', className)} />
);

export const SkeletonProductCard = () => (
  <div className="border border-[var(--line,#e0e0e0)] rounded-[5px] overflow-hidden">
    <Skeleton className="aspect-square rounded-none" />
    <div className="p-3 space-y-2">
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  </div>
);

export const SkeletonListRow = () => (
  <div className="flex items-center gap-3 p-3">
    <Skeleton className="w-12 h-12 shrink-0 rounded-[5px]" />
    <div className="min-w-0 flex-1 space-y-2">
      <Skeleton className="h-3.5 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  </div>
);

export const SkeletonTableRows = ({
  rows = 6,
  columns = 5,
  hasCheckbox = true,
  hasThumbnail = true,
  hasTrailingAction = true,
}: {
  rows?: number;
  columns: number;
  hasCheckbox?: boolean;
  hasThumbnail?: boolean;
  hasTrailingAction?: boolean;
}) => {
  const fixedCount = (hasCheckbox ? 1 : 0) + 1 /* first content cell */ + (hasTrailingAction ? 1 : 0);
  const middleCount = Math.max(0, columns - fixedCount);
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-b border-[var(--line,#f0f0f0)] last:border-0">
          {hasCheckbox && (
            <td className="px-3 py-3">
              <Skeleton className="w-4 h-4" />
            </td>
          )}
          <td className="px-3 py-3">
            {hasThumbnail ? (
              <div className="flex items-center gap-3">
                <Skeleton className="w-11 h-11 shrink-0 rounded-[5px]" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ) : (
              <Skeleton className="h-3.5 w-28" />
            )}
          </td>
          {Array.from({ length: middleCount }).map((_, j) => (
            <td key={j} className="px-3 py-3">
              <Skeleton className="h-3.5 w-16" />
            </td>
          ))}
          {hasTrailingAction && (
            <td className="px-3 py-3">
              <Skeleton className="h-3.5 w-14 ml-auto" />
            </td>
          )}
        </tr>
      ))}
    </>
  );
};

export const SkeletonStatTile = () => (
  <div className="border border-[var(--line,#e0e0e0)] rounded-[5px] p-4">
    <Skeleton className="h-3 w-20 mb-2.5" />
    <Skeleton className="h-6 w-16" />
  </div>
);

export const SkeletonFormField = ({ wide = false }: { wide?: boolean }) => (
  <div className="mb-4">
    <Skeleton className="h-3.5 w-24 mb-1.5" />
    <Skeleton className={wide ? 'h-24 w-full' : 'h-9 w-full'} />
  </div>
);
