import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import {
  CommunitiesContext,
  type CategoryFilter,
  type CommunitiesContextValue,
  type ProvinceFilter,
} from './communities-context';
import { communitiesMockAdapter } from './services/communitiesMockAdapter';
import type {
  CommunitiesAdapter,
  Community,
  CommunityAccessType,
  CommunityCategory,
  CommunityDetailPayload,
  CreateCommunityInput,
  MembershipStatus,
} from './types';

export interface CommunitiesProviderProps {
  children: ReactNode;
  adapter?: CommunitiesAdapter;
}

interface BackendCommunityItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  visibility: string;
  province: string;
  location_label: string;
  ward_number?: number;
  cover_image_url?: string;
  member_count: number;
}

interface BackendCommunityDetail extends BackendCommunityItem {
  rules?: Array<{ title: string; description: string }>;
  user_membership_status?: string | null;
  user_role?: string | null;
}

function getNextMembershipStatus(community: Community): MembershipStatus {
  if (community.membershipStatus === 'joined') {
    return 'not_joined';
  }
  if (community.membershipStatus === 'request_pending') {
    return 'not_joined';
  }
  return community.accessType === 'public' ? 'joined' : 'request_pending';
}

export function CommunitiesProvider({
  children,
  adapter = communitiesMockAdapter,
}: CommunitiesProviderProps) {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedProvince, setSelectedProvince] = useState<ProvinceFilter>('all');

  const [detail, setDetail] = useState<CommunityDetailPayload | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState<boolean>(false);

  const useLiveApi = adapter === communitiesMockAdapter && Boolean(getStoredAccessToken());

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useLiveApi) {
        const data = await apiClient.get<BackendCommunityItem[]>('/communities');
        const mapped: Community[] = (data || []).map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          description: c.description,
          category: (c.category?.toLowerCase() || 'civic') as CommunityCategory,
          coverImageUrl: c.cover_image_url || '',
          locationLabel: c.location_label,
          province: c.province || 'Bagmati Province',
          memberCount: c.member_count || 1,
          accessType: (c.visibility?.toLowerCase() === 'private' ? 'restricted' : 'public') as CommunityAccessType,
          membershipStatus: 'not_joined',
        }));
        setCommunities(mapped);
      } else {
        const data = await adapter.fetchCommunities();
        setCommunities(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load communities.');
    } finally {
      setIsLoading(false);
    }
  }, [adapter, useLiveApi]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadCommunityBySlug = useCallback(
    async (slug: string) => {
      const normalized = slug.trim();
      if (!normalized) {
        setDetail(null);
        setDetailError(null);
        setDetailNotFound(true);
        setIsDetailLoading(false);
        return;
      }

      setIsDetailLoading(true);
      setDetailError(null);
      setDetailNotFound(false);
      try {
        if (useLiveApi) {
          const res = await apiClient.get<BackendCommunityDetail>(`/communities/${encodeURIComponent(normalized)}`);
          setDetail({
            community: {
              id: res.id,
              slug: res.slug,
              name: res.name,
              description: res.description,
              category: (res.category?.toLowerCase() || 'civic') as CommunityCategory,
              coverImageUrl: res.cover_image_url || '',
              locationLabel: res.location_label,
              province: res.province || 'Bagmati Province',
              memberCount: res.member_count || 1,
              accessType: (res.visibility?.toLowerCase() === 'private' ? 'restricted' : 'public') as CommunityAccessType,
              membershipStatus:
                res.user_membership_status === 'ACTIVE'
                  ? 'joined'
                  : res.user_membership_status === 'PENDING'
                  ? 'request_pending'
                  : 'not_joined',
            },
            posts: [],
            announcements: [],
            members: [],
            events: [],
            rules: (res.rules || []).map((r) => r.title),
          });
        } else {
          const payload = await adapter.fetchCommunityBySlug(normalized);
          if (!payload) {
            setDetail(null);
            setDetailNotFound(true);
          } else {
            setDetail(payload);
          }
        }
      } catch (err) {
        setDetail(null);
        setDetailError(
          err instanceof Error ? err.message : 'Unable to load community details.',
        );
      } finally {
        setIsDetailLoading(false);
      }
    },
    [adapter, useLiveApi],
  );

  const provinces = useMemo(() => {
    const set = new Set<string>();
    communities.forEach((community) => {
      if (community.province) set.add(community.province);
    });
    return Array.from(set).sort();
  }, [communities]);

  const filteredCommunities = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return communities.filter((community) => {
      if (selectedCategory !== 'all' && community.category !== selectedCategory) {
        return false;
      }
      if (selectedProvince !== 'all' && community.province !== selectedProvince) {
        return false;
      }
      if (!query) return true;

      const haystack = [
        community.name,
        community.description,
        community.locationLabel,
        community.province,
        community.category,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [communities, searchQuery, selectedCategory, selectedProvince]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedProvince !== 'all';

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedProvince('all');
  }, []);

  const toggleMembership = useCallback(
    async (community: Community) => {
      if (useLiveApi) {
        if (community.membershipStatus === 'joined') {
          await apiClient.post(`/communities/${community.id}/leave`).catch(() => {});
          const updated: Community = { ...community, membershipStatus: 'not_joined', memberCount: Math.max(0, community.memberCount - 1) };
          setCommunities((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
          setDetail((prev) => (prev && prev.community.id === updated.id ? { ...prev, community: updated } : prev));
          return;
        } else {
          await apiClient.post(`/communities/${community.id}/join`).catch(() => {});
          const nextStatus: MembershipStatus = community.accessType === 'public' ? 'joined' : 'request_pending';
          const updated: Community = { ...community, membershipStatus: nextStatus, memberCount: nextStatus === 'joined' ? community.memberCount + 1 : community.memberCount };
          setCommunities((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
          setDetail((prev) => (prev && prev.community.id === updated.id ? { ...prev, community: updated } : prev));
          return;
        }
      }
      const nextStatus = getNextMembershipStatus(community);
      const updated = await adapter.updateMembership(community.id, nextStatus);
      setCommunities((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setDetail((prev) =>
        prev && prev.community.id === updated.id
          ? { ...prev, community: updated }
          : prev,
      );
    },
    [adapter, useLiveApi],
  );

  const createCommunity = useCallback(
    async (input: CreateCommunityInput): Promise<Community> => {
      if (useLiveApi) {
        const created = await apiClient.post<BackendCommunityItem>('/communities', {
          name: input.name,
          description: input.description,
          category: input.category.toUpperCase(),
          visibility: input.accessType === 'restricted' ? 'PRIVATE' : 'PUBLIC',
          province: input.province,
          location_label: input.locationLabel,
        });
        const newComm: Community = {
          id: created.id,
          slug: created.slug,
          name: created.name,
          description: created.description,
          category: (created.category?.toLowerCase() || 'civic') as CommunityCategory,
          coverImageUrl: created.cover_image_url || '',
          locationLabel: created.location_label,
          province: created.province,
          memberCount: created.member_count || 1,
          accessType: (created.visibility?.toLowerCase() === 'private' ? 'restricted' : 'public') as CommunityAccessType,
          membershipStatus: 'joined',
        };
        setCommunities((prev) => [newComm, ...prev]);
        return newComm;
      }
      const created = await adapter.createCommunity(input);
      setCommunities((prev) => [created, ...prev]);
      return created;
    },
    [adapter, useLiveApi],
  );

  const toggleDetailPostLike = useCallback((postId: string) => {
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId
            ? {
                ...post,
                isLiked: !post.isLiked,
                likeCount: post.isLiked ? Math.max(0, post.likeCount - 1) : post.likeCount + 1,
              }
            : post,
        ),
      };
    });
  }, []);

  const toggleDetailPostSave = useCallback((postId: string) => {
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId ? { ...post, isSaved: !post.isSaved } : post,
        ),
      };
    });
  }, []);

  const incrementDetailPostShare = useCallback((postId: string) => {
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId ? { ...post, shareCount: post.shareCount + 1 } : post,
        ),
      };
    });
  }, []);

  const addDetailPostComment = useCallback(
    (postId: string, authorName: string, text: string, authorAvatarUrl?: string) => {
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.map((post) =>
            post.id === postId
              ? {
                  ...post,
                  commentCount: post.commentCount + 1,
                  comments: [
                    ...post.comments,
                    {
                      id: `comm-comment-${Date.now()}`,
                      authorName,
                      authorAvatarUrl,
                      createdAtLabel: 'Just now',
                      text,
                    },
                  ],
                }
              : post,
          ),
        };
      });
    },
    [],
  );

  const value = useMemo<CommunitiesContextValue>(
    () => ({
      communities,
      filteredCommunities,
      provinces,
      isLoading,
      error,
      searchQuery,
      selectedCategory,
      selectedProvince,
      hasActiveFilters,
      detail,
      isDetailLoading,
      detailError,
      detailNotFound,
      setSearchQuery,
      setSelectedCategory,
      setSelectedProvince,
      clearFilters,
      reload,
      loadCommunityBySlug,
      toggleMembership,
      createCommunity,
      toggleDetailPostLike,
      toggleDetailPostSave,
      incrementDetailPostShare,
      addDetailPostComment,
    }),
    [
      communities,
      filteredCommunities,
      provinces,
      isLoading,
      error,
      searchQuery,
      selectedCategory,
      selectedProvince,
      hasActiveFilters,
      detail,
      isDetailLoading,
      detailError,
      detailNotFound,
      clearFilters,
      reload,
      loadCommunityBySlug,
      toggleMembership,
      createCommunity,
      toggleDetailPostLike,
      toggleDetailPostSave,
      incrementDetailPostShare,
      addDetailPostComment,
    ],
  );

  return <CommunitiesContext.Provider value={value}>{children}</CommunitiesContext.Provider>;
}
