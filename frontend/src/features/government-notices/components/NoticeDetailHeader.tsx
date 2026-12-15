import React from 'react';
import { GovernmentNotice } from '../types';
import { CATEGORY_LABELS } from '../types';
import { NoticePriorityBadge } from './NoticePriorityBadge';

interface NoticeDetailHeaderProps {
  notice: GovernmentNotice;
  onNavigateBack?: () => void;
}

export const NoticeDetailHeader: React.FC<NoticeDetailHeaderProps> = ({
  notice,
  onNavigateBack,
}) => {
  return (
    <header className="space-y-4">
      {/* Navigation & Breadcrumbs */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-label-xs text-light-on-surface-variant">
        <div className="flex items-center gap-2">
          {onNavigateBack && (
            <button
              type="button"
              onClick={onNavigateBack}
              className="inline-flex items-center gap-1.5 p-1.5 pr-2.5 rounded hover:bg-light-surface-container text-light-primary font-semibold transition-colors"
              aria-label="Back to government notices feed"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
              <span>Back to Notices</span>
            </button>
          )}

          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-light-on-surface-variant/80">
            <span>Home</span>
            <span>/</span>
            <span className="hover:underline cursor-pointer" onClick={onNavigateBack}>
              Government Notices
            </span>
            <span>/</span>
            <span className="text-light-on-surface font-medium truncate max-w-xs">
              {notice.referenceNumber}
            </span>
          </nav>
        </div>

        {/* Demo Disclaimer Badge */}
        {notice.isDemo && (
          <span className="px-2 py-0.5 rounded text-[11px] font-mono tracking-wider uppercase bg-amber-50 text-amber-800 border border-amber-200">
            DEMONSTRATION RECORD
          </span>
        )}
      </div>

      {/* Main Notice Heading Area */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-label-xs">
          <NoticePriorityBadge priority={notice.priority} />

          <span className="px-2 py-0.5 rounded bg-light-surface text-light-on-surface-variant border border-light-outline font-medium">
            {CATEGORY_LABELS[notice.category] || notice.category}
          </span>

          {notice.wardNumber && (
            <span className="px-2 py-0.5 rounded bg-light-primary-container text-light-primary font-semibold">
              Ward {notice.wardNumber} Jurisdiction
            </span>
          )}

          <span className="font-mono text-light-on-surface-variant">
            Ref: {notice.referenceNumber}
          </span>
        </div>

        <h1 className="text-display-sm sm:text-2xl lg:text-3xl font-display font-bold text-light-on-surface leading-tight">
          {notice.title}
        </h1>
      </div>
    </header>
  );
};
