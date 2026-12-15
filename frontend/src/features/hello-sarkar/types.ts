/**
 * Types for Hello Sarkar Grievance Preparation Feature (/hello-sarkar/:postId)
 * Nepal Community Network / WardWise 2.0
 */

export interface SourcePostSummary {
  id: string;
  authorName: string;
  authorAvatarUrl: string;
  communityName: string;
  timestamp: string;
  locationTag: string;
  content: string;
}

export interface AttachedEvidence {
  fileName: string;
  imageUrl: string;
  altText: string;
  sourceLabel: string;
}

export interface GrievanceFormData {
  title: string;
  category: string;
  authority: string;
  province: string;
  districtMunicipality: string;
  ward: string;
  description: string;
  consentChecked: boolean;
}

export interface GrievanceFormErrors {
  title?: string;
  category?: string;
  authority?: string;
  province?: string;
  districtMunicipality?: string;
  ward?: string;
  description?: string;
  consentChecked?: string;
}

export interface GrievanceItem {
  id: string;
  owner_id?: string;
  reference_number?: string | null;
  title: string;
  description: string;
  category: string;
  authority: string;
  ward_number?: number | null;
  status: string;
  status_notes?: string | null;
  attachments?: string[];
  created_at: string;
  updated_at?: string;
  citizen_name?: string | null;
}

export interface GrievanceEvent {
  id: string;
  grievance_id: string;
  actor_id: string;
  action: string;
  metadata_json?: Record<string, unknown> | null;
  created_at: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  isComplete: boolean;
  isExternalLink?: boolean;
}

export interface HelloSarkarInitialData {
  postId: string;
  sourcePost?: SourcePostSummary;
  evidence?: AttachedEvidence;
  categories: string[];
  authoritySuggestions: string[];
  defaultValues: GrievanceFormData;
  checklist: ChecklistItem[];
}
