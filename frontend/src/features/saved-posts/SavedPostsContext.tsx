import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { SavedPostsContext, type SavedPostsContextValue } from './saved-posts-context';
import { savedPostsMockAdapter } from './services/savedPostsMockAdapter';
import type { SavedCollection, SavedPostItem, SavedPostsAdapter } from './types';

export interface SavedPostsProviderProps {
  children: ReactNode;
  adapter?: SavedPostsAdapter;
}

interface SavedPostsApiResponse {
  items: Array<{
    id: string;
    content?: string;
    body?: string;
    created_at?: string;
    createdAtLabel?: string;
    locationLabel?: string;
    visibility?: string;
    media?: {
      type?: string;
      url: string;
      alt?: string;
    };
    author?: {
      id?: string;
      name?: string;
      full_name?: string;
      avatarUrl?: string;
    };
    community?: {
      id: string;
      name: string;
    };
    likeCount?: number;
    like_count?: number;
    commentCount?: number;
    comment_count?: number;
    shareCount?: number;
    share_count?: number;
    isLiked?: boolean;
    is_liked?: boolean;
  }>;
  total: number;
}

export function SavedPostsProvider({
  children,
  adapter = savedPostsMockAdapter,
}: SavedPostsProviderProps) {
  const [items, setItems] = useState<SavedPostItem[]>([]);
  const [collections, setCollections] = useState<SavedCollection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const useLiveApi = import.meta.env.MODE !== 'test' && adapter === savedPostsMockAdapter;

  const loadSavedPosts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useLiveApi) {
        if (!getStoredAccessToken()) {
          setItems([]);
          setCollections([]);
          return;
        }
        const res = await apiClient.get<SavedPostsApiResponse>('/saved-posts/');
        const mapped: SavedPostItem[] = (res.items || []).map((p) => ({
          id: p.id,
          collectionId: 'all',
          collectionName: 'All Saved',
          savedAtLabel: 'Saved',
          originalTo: '/',
          post: {
            id: p.id,
            author: {
              id: p.author?.id ?? 'user',
              name: p.author?.name ?? p.author?.full_name ?? 'WardWise User',
              profileTo: p.author?.id ? `/profile/${p.author.id}` : undefined,
            },
            community: p.community
              ? { id: p.community.id, name: p.community.name, to: `/communities/${p.community.id}` }
              : undefined,
            createdAtLabel: p.createdAtLabel ?? 'Recent',
            locationLabel: p.locationLabel,
            visibility: (p.visibility === 'community_only' ? 'community' : 'public') as 'public' | 'community',
            content: p.content ?? p.body ?? '',
            media: p.media
              ? {
                  type: 'image',
                  url: p.media.url,
                  alt: p.media.alt ?? 'Post media',
                  variant: 'compact-left',
                }
              : undefined,
            likeCount: p.likeCount ?? p.like_count ?? 0,
            commentCount: p.commentCount ?? p.comment_count ?? 0,
            shareCount: p.shareCount ?? p.share_count ?? 0,
            isLiked: Boolean(p.isLiked ?? p.is_liked),
            isSaved: true,
          },
        }));
        setItems(mapped);
        setCollections([]);
      } else {
        const payload = await adapter.fetchSavedPosts();
        setItems(payload.items);
        setCollections(payload.collections);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved posts.');
    } finally {
      setIsLoading(false);
    }
  }, [adapter, useLiveApi]);

  useEffect(() => {
    void loadSavedPosts();
  }, [loadSavedPosts]);

  const unsaveItem = useCallback((savedItemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== savedItemId));
    if (getStoredAccessToken()) {
      void apiClient.post(`/posts/${encodeURIComponent(savedItemId)}/save`).catch(() => {});
    }
  }, []);

  const createCollection = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = slug || `collection-${Date.now()}`;
    setCollections((prev) => {
      if (prev.some((col) => col.id === id)) return prev;
      return [...prev, { id, name: trimmed }];
    });
  }, []);

  const toggleLikeSavedPost = useCallback((savedItemId: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === savedItemId
          ? {
              ...item,
              post: {
                ...item.post,
                isLiked: !item.post.isLiked,
                likeCount: item.post.isLiked
                  ? Math.max(0, item.post.likeCount - 1)
                  : item.post.likeCount + 1,
              },
            }
          : item,
      ),
    );
  }, []);

  const incrementShareSavedPost = useCallback((savedItemId: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === savedItemId
          ? {
              ...item,
              post: { ...item.post, shareCount: item.post.shareCount + 1 },
            }
          : item,
      ),
    );
  }, []);

  const value = useMemo<SavedPostsContextValue>(
    () => ({
      items,
      collections,
      selectedCollectionId,
      searchQuery,
      isLoading,
      error,
      setSelectedCollectionId,
      setSearchQuery,
      reload: loadSavedPosts,
      unsaveItem,
      createCollection,
      toggleLikeSavedPost,
      incrementShareSavedPost,
    }),
    [
      items,
      collections,
      selectedCollectionId,
      searchQuery,
      isLoading,
      error,
      loadSavedPosts,
      unsaveItem,
      createCollection,
      toggleLikeSavedPost,
      incrementShareSavedPost,
    ],
  );

  return <SavedPostsContext.Provider value={value}>{children}</SavedPostsContext.Provider>;
}
