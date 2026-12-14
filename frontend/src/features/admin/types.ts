export type NoticeDraftStatus =
  | 'drafted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'published'
  | 'archived';

export type NoticePriority = 'low' | 'normal' | 'high' | 'urgent';

export interface NoticeDraftListItem {
  id: string;
  title_nepali: string;
  title_english: string | null;
  category: string;
  ward_number: number | null;
  issuer: string;
  published_date_bs: string | null;
  published_date_ad: string | null;
  priority: NoticePriority;
  status: NoticeDraftStatus;
  extraction_id: string | null;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
}

export interface NoticeDraftListResponse {
  items: NoticeDraftListItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface NoticeDocumentMeta {
  id: string;
  filename: string;
  mime_type: string;
  file_size_bytes: number;
  checksum_sha256: string;
  uploaded_at: string;
}

export interface NoticeExtractionInfo {
  id: string;
  document_id: string;
  ai_provider: string;
  model_version: string;
  raw_ocr_text: string | null;
  extracted_fields: Record<string, unknown>;
  confidence_scores: Record<string, number>;
  extraction_warnings: string[];
  created_at: string;
}

export interface NoticeReviewItem {
  id: string;
  reviewer_user_id: string;
  decision: string;
  feedback_notes: string | null;
  reviewed_at: string;
}

export interface NoticePublicationState {
  is_published: boolean;
  published_notice_id: string | null;
  canonical_post_id: string | null;
  published_at: string | null;
}

export interface NoticeDraftDetailResponse extends NoticeDraftListItem {
  summary_nepali: string | null;
  summary_english: string | null;
  document: NoticeDocumentMeta | null;
  extraction: NoticeExtractionInfo | null;
  reviews: NoticeReviewItem[];
  publication: NoticePublicationState;
}

export interface NoticeDraftUpdatePayload {
  title_nepali?: string;
  title_english?: string | null;
  category?: string;
  ward_number?: number | null;
  issuer?: string;
  published_date_bs?: string | null;
  summary_nepali?: string | null;
  summary_english?: string | null;
  priority?: NoticePriority;
}

export interface NoticeUploadResponse {
  document_id: string;
  filename: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  checksum_sha256: string;
  uploaded_at: string;
}

export interface NoticeProcessOcrResponse {
  job_id: string;
  document_id: string;
  status: string;
  extraction_id?: string | null;
  draft_id?: string | null;
}

export interface GovernmentNoticeItem {
  id: string;
  title_nepali: string;
  title_english: string | null;
  category: string;
  ward_number: number;
  issuer: string;
  published_date_bs: string | null;
  published_date_ad: string | null;
  summary_nepali: string | null;
  summary_english: string | null;
  priority: string;
  status: string;
  original_document_id: string | null;
  published_by_user_id: string;
  published_at: string;
  created_at: string;
  updated_at: string;
  canonical_post_id: string | null;
}

export interface NoticeAuditLogItem {
  id: string;
  notice_id: string;
  actor_id: string;
  from_status: string;
  to_status: string;
  reason: string | null;
  request_id: string | null;
  extra_metadata: Record<string, unknown> | null;
  timestamp: string;
}

