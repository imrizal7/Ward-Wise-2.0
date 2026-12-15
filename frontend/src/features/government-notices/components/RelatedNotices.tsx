import React from 'react';
import { GovernmentNotice } from '../types';
import { CATEGORY_LABELS } from '../types';
import { NoticePriorityBadge } from './NoticePriorityBadge';

interface RelatedNoticesProps {
  currentNotice: GovernmentNotice;
  allNotices: GovernmentNotice[];
  onSelectNotice?: (noticeId: string) => void;
}

export const RelatedNotices: React.FC<RelatedNoticesProps> = ({
  currentNotice,
  allNotices,
  onSelectNotice,
}) => {
  // Find related notices sharing the same category or issuing authority, excluding current
  const related = allNotices
    .filter((n) => n.id !== currentNotice.id)
    .filter(
      (n) =>
        n.category === currentNotice.category ||
        n.issuingAuthority === currentNotice.issuingAuthority ||
        n.wardNumber === currentNotice.wardNumber
    )
    .slice(0, 3);

  if (related.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="related-notices-heading" className="bg-light-surface-container rounded-lg border border-light-outline p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-light-outline/60">
        <h3 id="related-notices-heading" className="text-title-md font-body font-semibold text-light-on-surface">
          Related Civic Bulletins
        </h3>
        <span className="text-label-xs text-light-on-surface-variant font-medium">
          Category & Ward Match
        </span>
      </div>

      <div className="space-y-3">
        {related.map((notice) => (
          <div
            key={notice.id}
            className="p-3.5 rounded bg-light-surface border border-light-outline hover:border-light-primary/40 transition-all space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-label-xs">
              <div className="flex items-center gap-1.5">
                <NoticePriorityBadge priority={notice.priority} />
                <span className="text-light-on-surface-variant font-medium">
                  {CATEGORY_LABELS[notice.category] || notice.category}
                </span>
              </div>
              <span className="text-light-on-surface-variant/80 font-mono text-[11px]">
                {notice.publishedDate}
              </span>
            </div>

            <h4
              onClick={() => onSelectNotice?.(notice.id)}
              className="text-body-md font-semibold text-light-on-surface hover:text-light-primary cursor-pointer line-clamp-2 leading-snug"
            >
              {notice.title}
            </h4>

            <div className="flex items-center justify-between text-label-xs text-light-on-surface-variant pt-1">
              <span className="truncate max-w-[200px]">{notice.issuingAuthority}</span>

              {onSelectNotice && (
                <button
                  type="button"
                  onClick={() => onSelectNotice(notice.id)}
                  className="font-semibold text-light-primary hover:underline shrink-0"
                >
                  View Notice →
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
