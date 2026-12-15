import {
  ApiError,
  apiClient,
  getApiBaseUrl,
  getStoredAccessToken,
} from '@/services/apiClient';
import type { CreatePostInput, FeedComment, FeedPost } from '../types';

interface BackendPostItem {
  id: string;
  author?: {
    id?: string | null;
    name: string;
    avatarUrl?: string | null;
    profileTo?: string | null;
  } | null;
  community?: {
    id: string;
    name: string;
    to?: string | null;
  } | null;
  content?: string;
  body?: string;
  source_type?: string;
  sourceType?: string;
  visibility?: string;
  scope?: string;
  locationLabel?: string | null;
  media?: {
    type?: string;
    url: string;
    alt?: string;
    variant?: string;
    categoryLabel?: string;
    headline?: string;
    summary?: string;
  } | null;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  isLiked?: boolean;
  isSaved?: boolean;
  geminiSummary?: string | null;
  createdAtLabel?: string;
}

interface FeedResponse {
  items: BackendPostItem[];
}

function mapPost(item: BackendPostItem): FeedPost {
  const srcType = item.sourceType ?? item.source_type ?? 'global';
  const visibility: FeedPost['visibility'] =
    item.visibility === 'community_only' || item.visibility === 'ward_only'
      ? 'community'
      : 'public';
  return {
    id: item.id,
    author: {
      id: item.author?.id ?? 'unknown',
      name: item.author?.name ?? 'WardWise User',
      avatarUrl: item.author?.avatarUrl ?? undefined,
      profileTo: item.author?.id ? `/profile/${item.author.id}` : item.author?.profileTo ?? undefined,
    },
    community: item.community
      ? {
          id: item.community.id,
          name: item.community.name,
          to: item.community.to ?? `/communities/${item.community.id}`,
        }
      : undefined,
    createdAtLabel: item.createdAtLabel ?? 'Just now',
    locationLabel: item.locationLabel ?? undefined,
    visibility,
    content: item.content ?? item.body ?? '',
    media: item.media
      ? {
          type: item.media.type === 'video' ? 'video' : 'image',
          url: item.media.url,
          alt: item.media.alt ?? 'Post attachment',
          variant:
            item.media.variant === 'compact-left' ? 'compact-left' : 'full',
          categoryLabel: item.media.categoryLabel ?? (srcType === 'government_notice' ? 'Official Government Notice' : undefined),
          headline: item.media.headline ?? undefined,
          summary: item.media.summary ?? undefined,
        }
      : undefined,
    likeCount: item.likeCount ?? 0,
    commentCount: item.commentCount ?? 0,
    shareCount: item.shareCount ?? 0,
    isLiked: Boolean(item.isLiked),
    isSaved: Boolean(item.isSaved),
    scope: item.scope === 'community' ? 'community' : 'national',
    isFollowingAuthor: false,
    comments: [],
    geminiSummary: item.geminiSummary ?? undefined,
  };
}

export async function fetchFeedFromApi(sourceType?: string): Promise<FeedPost[]> {
  const qs = sourceType ? `?source_type=${encodeURIComponent(sourceType)}` : '';
  const data = await apiClient.get<FeedResponse>(`/feed/${qs}`);
  return (data.items ?? []).map(mapPost);
}

export async function uploadMediaFile(file: File): Promise<{ url: string; originalName: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${getApiBaseUrl()}/storage/upload`, {
    method: 'POST',
    headers,
    body: formData,
  });
  if (!response.ok) {
    let detail = response.statusText || `Upload failed (${response.status})`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore
    }
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as { url: string; originalName: string };
}

export async function createPostInApi(input: CreatePostInput): Promise<FeedPost> {
  const payload = {
    body: input.content.trim(),
    content: input.content.trim(),
    type: input.mediaUrl ? 'image' : 'text',
    location_label: input.locationLabel?.trim() || undefined,
    media: input.mediaUrl
      ? {
          type: 'image',
          url: input.mediaUrl,
          alt: input.mediaAlt ?? 'Attached photo',
          variant: 'full',
        }
      : undefined,
  };
  const created = await apiClient.post<BackendPostItem>('/posts/', payload);
  return mapPost(created);
}

export async function deletePostInApi(postId: string): Promise<void> {
  await apiClient.delete(`/posts/${postId}`);
}

export async function toggleLikeInApi(postId: string): Promise<{ isLiked: boolean; likeCount: number }> {
  return apiClient.post<{ isLiked: boolean; likeCount: number }>(`/posts/${postId}/reactions`, {
    reaction_type: 'like',
  });
}

export async function toggleSaveInApi(postId: string): Promise<{ isSaved: boolean }> {
  return apiClient.post<{ isSaved: boolean }>(`/posts/${postId}/save`);
}

interface BackendCommentItem {
  id: string;
  body?: string;
  content?: string;
  author?: {
    name?: string;
    avatarUrl?: string | null;
  } | null;
  createdAtLabel?: string;
}

export async function fetchCommentsFromApi(postId: string): Promise<FeedComment[]> {
  const res = await apiClient.get<{ items: BackendCommentItem[] }>(`/posts/${postId}/comments`);
  return (res.items ?? []).map((c) => ({
    id: c.id,
    authorName: c.author?.name ?? 'WardWise User',
    authorAvatarUrl: c.author?.avatarUrl ?? undefined,
    createdAtLabel: c.createdAtLabel ?? 'Just now',
    text: c.body ?? c.content ?? '',
  }));
}

export async function addCommentInApi(postId: string, text: string): Promise<FeedComment> {
  const trimmed = text.trim();
  const res = await apiClient.post<BackendCommentItem>(`/posts/${postId}/comments`, {
    content: trimmed,
    body: trimmed,
  });
  return {
    id: res.id,
    authorName: res.author?.name ?? 'WardWise User',
    authorAvatarUrl: res.author?.avatarUrl ?? undefined,
    createdAtLabel: res.createdAtLabel ?? 'Just now',
    text: res.content ?? res.body ?? trimmed,
  };
}
