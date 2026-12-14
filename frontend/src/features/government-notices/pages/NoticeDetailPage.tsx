import React, { useEffect, useMemo, useState } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { GovernmentNotice, NoticeCategory, NoticePriority } from '../types';
import { MOCK_GOVERNMENT_NOTICES } from '../mockData';
import { NoticeDetailHeader } from '../components/NoticeDetailHeader';
import { NoticeMetadataCard } from '../components/NoticeMetadataCard';
import { NoticeContent } from '../components/NoticeContent';
import { NoticeAttachmentList } from '../components/NoticeAttachmentList';
import { NoticeShareActions } from '../components/NoticeShareActions';
import { RelatedNotices } from '../components/RelatedNotices';
import { NoticeNotFound } from '../components/NoticeNotFound';

export interface NoticeDetailPageProps {
  noticeId?: string;
  allNotices?: GovernmentNotice[];
  onNavigateBack?: () => void;
  onNavigateToNotice?: (noticeId: string) => void;
}

interface BackendPublishedNoticeDetail {
  id: string;
  title_nepali: string;
  title_english?: string | null;
  category: string;
  ward_number?: number | null;
  issuer: string;
  published_date_ad?: string | null;
  published_at: string;
  summary_nepali?: string | null;
  summary_english?: string | null;
  priority: string;
  original_document_id?: string | null;
  document_url?: string | null;
  document_filename?: string | null;
}

export const NoticeDetailPage: React.FC<NoticeDetailPageProps> = ({
  noticeId,
  allNotices,
  onNavigateBack,
  onNavigateToNotice,
}) => {
  const isLive = allNotices === undefined && Boolean(getStoredAccessToken());
  const [liveNotice, setLiveNotice] = useState<GovernmentNotice | null>(null);
  const [loading, setLoading] = useState(isLive && Boolean(noticeId));

  useEffect(() => {
    if (!isLive || !noticeId) return;
    let cancelled = false;
    setLoading(true);
    void apiClient
      .get<BackendPublishedNoticeDetail>(`/notices/${encodeURIComponent(noticeId)}`)
      .then((row) => {
        if (cancelled) return;
        const validCats: NoticeCategory[] = [
          'announcement',
          'public-safety',
          'education',
          'health',
          'infrastructure',
          'local-administration',
        ];
        const category = (
          validCats.includes(row.category as NoticeCategory) ? row.category : 'announcement'
        ) as NoticeCategory;
        const priority: NoticePriority =
          row.priority === 'urgent'
            ? 'urgent'
            : row.priority === 'high' || row.priority === 'important'
              ? 'important'
              : 'normal';
        setLiveNotice({
          id: row.id,
          referenceNumber: row.id.slice(0, 8).toUpperCase(),
          title: row.title_english || row.title_nepali,
          description:
            row.summary_english || row.summary_nepali || 'Official municipal government notice.',
          issuingAuthority: row.issuer,
          category,
          priority,
          publishedDate: (row.published_date_ad || row.published_at).slice(0, 10),
          wardNumber: row.ward_number ?? undefined,
          location: row.ward_number ? `Ward ${row.ward_number}` : undefined,
          attachmentsCount: row.document_url || row.original_document_id ? 1 : 0,
          documentUrl: row.document_url ?? undefined,
          documentFilename: row.document_filename ?? undefined,
          isDemo: false,
        });
      })
      .catch(() => {
        if (!cancelled) setLiveNotice(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLive, noticeId]);

  const resolvedNotices = useMemo(
    () => allNotices ?? (isLive ? (liveNotice ? [liveNotice] : []) : MOCK_GOVERNMENT_NOTICES),
    [allNotices, isLive, liveNotice],
  );

  // Resolve notice by noticeId or fallback to the first notice if no ID is passed (demo mode)
  const currentNotice = useMemo(() => {
    if (isLive) return liveNotice;
    if (!noticeId) {
      return resolvedNotices[0] || null;
    }
    return resolvedNotices.find((n) => n.id === noticeId) || null;
  }, [isLive, liveNotice, noticeId, resolvedNotices]);

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-sm text-light-on-surface-variant">
        Loading government notice...
      </div>
    );
  }

  if (!currentNotice) {
    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <NoticeNotFound noticeId={noticeId} onNavigateBack={onNavigateBack} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <NoticeDetailHeader
          notice={currentNotice}
          onNavigateBack={onNavigateBack}
        />

        {/* 2-Column Responsive Layout: Content + Metadata Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Notice Body (2 cols on lg) */}
          <div className="lg:col-span-2 space-y-6">
            <NoticeContent notice={currentNotice} />

            <NoticeAttachmentList
              attachmentsCount={currentNotice.attachmentsCount}
              referenceNumber={currentNotice.referenceNumber}
              documentUrl={currentNotice.documentUrl}
              documentFilename={currentNotice.documentFilename}
            />

            <NoticeShareActions
              notice={currentNotice}
              onNavigateBack={onNavigateBack}
            />
          </div>

          {/* Sidebar Area (1 col on lg) */}
          <aside className="space-y-6">
            <NoticeMetadataCard notice={currentNotice} />

            <RelatedNotices
              currentNotice={currentNotice}
              allNotices={resolvedNotices}
              onSelectNotice={onNavigateToNotice}
            />
          </aside>
        </div>

        {/* Civic Transparency Footer */}
        <footer className="pt-6 pb-8 border-t border-light-outline text-center space-y-1">
          <p className="text-label-xs text-light-on-surface-variant/80">
            WardWise 2.0 Civic Information Service • Official notices published for citizen awareness.
          </p>
          <p className="text-[11px] text-light-on-surface-variant/60">
            Official seal & verification authority: {currentNotice.issuingAuthority}.
          </p>
        </footer>
      </div>
    </div>
  );
};
