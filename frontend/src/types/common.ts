import type { ReactNode } from 'react';
export type { ThemeMode } from '@/styles/tokens';

export interface UserSummary {
  id: string;
  name: string;
  avatarUrl?: string;
  subtitle?: string;
  location?: string;
  isOnline?: boolean;
}

export interface NavItem {
  id: string;
  label: string;
  to: string;
  icon: string;
  badgeCount?: number;
  end?: boolean;
}

export interface CommunityShortcut {
  id: string;
  name: string;
  to: string;
  avatarUrl?: string;
}

export interface LocalPulseItem {
  id: string;
  icon: string;
  title: string;
  meta: string;
  to: string;
}

export interface PostAuthor {
  id: string;
  name: string;
  avatarUrl?: string;
  profileTo?: string;
}

export interface PostCommunityRef {
  id: string;
  name: string;
  to?: string;
}

export interface PostMedia {
  type: 'image' | 'video' | 'pdf';
  url: string;
  alt: string;
  variant?: 'full' | 'compact-left';
  categoryLabel?: string;
  headline?: string;
  summary?: string;
}

export type PostVisibility = 'public' | 'community' | 'ward';

export interface PostData {
  id: string;
  author: PostAuthor;
  community?: PostCommunityRef;
  createdAtLabel: string;
  locationLabel?: string;
  visibility?: PostVisibility;
  content: string;
  media?: PostMedia;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  isLiked?: boolean;
  isSaved?: boolean;
  sourceType?: string;
}

export interface PostOverflowAction {
  id: string;
  label: string;
  icon: string;
  tone?: 'default' | 'primary' | 'danger';
  onSelect: (post: PostData) => void;
}

export interface PostCardRenderSlots {
  headerBadge?: ReactNode;
  extraActions?: ReactNode;
}
