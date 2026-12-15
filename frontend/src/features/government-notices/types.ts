/**
 * WardWise 2.0 - Government Notices Types
 * Feature: Public Government Notices (/notices)
 */

export type NoticePriority = 'normal' | 'important' | 'urgent';

export type NoticeCategory =
  | 'all'
  | 'announcement'
  | 'public-safety'
  | 'education'
  | 'health'
  | 'infrastructure'
  | 'local-administration';

export interface GovernmentNotice {
  id: string;
  referenceNumber: string;
  title: string;
  description: string;
  issuingAuthority: string;
  department?: string;
  category: NoticeCategory;
  priority: NoticePriority;
  publishedDate: string; // ISO format or formatted string (e.g., "2026-12-08")
  expiryDate?: string;
  wardNumber?: number;
  location?: string;
  attachmentsCount?: number;
  documentUrl?: string;
  documentFilename?: string;
  isDemo: boolean;
  contactEmail?: string;
  contactPhone?: string;
  officialGazetteNumber?: string;
}

export interface NoticeFilterState {
  searchQuery: string;
  category: NoticeCategory;
  priority: 'all' | NoticePriority;
  issuingAuthority: string;
  ward: string; // 'all' or specific ward number
  sortBy: 'latest' | 'oldest' | 'priority';
}

export const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Notices',
  announcement: 'Government Announcement',
  'public-safety': 'Public Safety',
  education: 'Education',
  health: 'Health',
  infrastructure: 'Infrastructure',
  'local-administration': 'Local Administration',
};

