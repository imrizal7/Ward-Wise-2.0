import React from 'react';
import { GovernmentNotice } from '../types';
import { CATEGORY_LABELS } from '../types';
import { NoticePriorityBadge } from './NoticePriorityBadge';

interface NoticeCardProps {
  notice: GovernmentNotice;
  onSelectNotice?: (noticeId: string) => void;
}

export const NoticeCard: React.FC<NoticeCardProps> = ({ notice, onSelectNotice }) => {
  const handleAction = () => {
    if (onSelectNotice) {
      onSelectNotice(notice.id);
    }
  };

  return (
    <article className="bg-light-surface-container rounded-lg border border-light-outline p-5 shadow-sm hover:border-light-primary/40 transition-all space-y-4">
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline/60 pb-2.5">
        <div className="flex flex-wrap items-center gap-2 text-label-xs">
          <NoticePriorityBadge priority={notice.priority} />
          
          <span className="px-2 py-0.5 rounded bg-light-surface text-light-on-surface-variant border border-light-outline font-medium">
            {CATEGORY_LABELS[notice.category] || notice.category}
          </span>

          {notice.wardNumber && (
            <span className="px-2 py-0.5 rounded bg-light-primary-container text-light-primary font-semibold">
              Ward {notice.wardNumber}
            </span>
          )}

          {notice.isDemo && (
            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono tracking-wider uppercase bg-amber-50 text-amber-800 border border-amber-200">
              DEMO NOTICE
            </span>
          )}
        </div>

        <div className="text-label-xs font-mono text-light-on-surface-variant flex items-center gap-1">
          <span className="font-sans text-light-on-surface-variant/70">Ref:</span>
          <span>{notice.referenceNumber}</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-2">
        <h3
          onClick={handleAction}
          className="text-title-lg font-display font-bold text-light-on-surface hover:text-light-primary cursor-pointer transition-colors leading-snug"
        >
          {notice.title}
        </h3>

        <p className="text-body-md text-light-on-surface-variant line-clamp-3 leading-relaxed">
          {notice.description}
        </p>
      </div>

      {/* Issuing Authority & Location */}
      <div className="bg-light-surface/60 rounded p-3 border border-light-outline/40 space-y-1 text-label-md">
        <div className="flex items-center gap-1.5 text-light-on-surface font-semibold">
          <svg
            className="w-4 h-4 text-light-primary shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
            />
          </svg>
          <span>{notice.issuingAuthority}</span>
          {notice.department && (
            <span className="text-light-on-surface-variant font-normal">
              • {notice.department}
            </span>
          )}
        </div>

        {notice.location && (
          <div className="flex items-center gap-1.5 text-light-on-surface-variant text-label-xs">
            <svg
              className="w-3.5 h-3.5 text-light-on-surface-variant shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span>{notice.location}</span>
          </div>
        )}
      </div>

      {/* Footer Meta & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline/60 text-label-xs text-light-on-surface-variant">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1">
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>Published: {notice.publishedDate}</span>
          </div>

          {notice.expiryDate && (
            <div className="flex items-center gap-1 text-light-on-surface-variant/80">
              <span className="font-medium">Valid until:</span>
              <span>{notice.expiryDate}</span>
            </div>
          )}

          {typeof notice.attachmentsCount === 'number' && notice.attachmentsCount > 0 && (
            <div className="flex items-center gap-1 text-light-primary font-medium">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                />
              </svg>
              <span>{notice.attachmentsCount} Attachment(s)</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleAction}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-label-md font-semibold text-light-primary bg-light-primary-container hover:bg-light-primary hover:text-light-on-primary transition-all shadow-xs"
        >
          <span>View Notice</span>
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
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>
      </div>
    </article>
  );
};
