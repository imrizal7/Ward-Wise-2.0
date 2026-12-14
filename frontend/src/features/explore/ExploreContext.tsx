import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import type { Community, CommunityAccessType, CommunityCategory } from '@/features/communities';
import { ExploreContext, type ExploreContextValue } from './explore-context';
import { exploreMockAdapter } from './services/exploreMockAdapter';
import type {
  ExploreAdapter,
  ExploreCategory,
  ExplorePerson,
  ExplorePost,
  TrendingDiscussion,
} from './types';

export interface ExploreProviderProps {
  children: ReactNode;
  adapter?: ExploreAdapter;
}

interface BackendExploreCommunity {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  location_label: string;
  province?: string;
  member_count: number;
  visibility: string;
}

interface BackendExploreNotice {
  id: string;
  content?: string;
  body?: string;
  author?: { id?: string; name?: string; profileTo?: string };
  createdAt?: string;
  createdAtLabel?: string;
  locationLabel?: string;
  sourceType?: string;
}

interface BackendExploreResponse {
  trending_communities: BackendExploreCommunity[];
  upcoming_events: unknown[];
  suggested_communities: BackendExploreCommunity[];
  government_notices: BackendExploreNotice[];
  ranking_metadata?: Record<string, unknown>;
}

const COMMUNITY_TO_EXPLORE_CATEGORY: Record<CommunityCategory, Exclude<ExploreCategory, 'all'>> = {
  civic: 'civic-roads',
  local: 'local-economy',
  technology: 'local-economy',
  education: 'education',
  culture: 'heritage-culture',
  environment: 'environment',
};

export function ExploreProvider({
  children,
  adapter = exploreMockAdapter,
}: ExploreProviderProps) {
  const [trending, setTrending] = useState<TrendingDiscussion[]>([]);
  const [posts, setPosts] = useState<ExplorePost[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [people, setPeople] = useState<ExplorePerson[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<ExploreCategory>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');

  const useLiveApi =
    import.meta.env.MODE !== 'test' &&
    adapter === exploreMockAdapter &&
    Boolean(getStoredAccessToken());

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useLiveApi) {
        try {
          const payload = await apiClient.get<BackendExploreResponse>('/explore');
          const commsRaw = [
            ...(payload.trending_communities || []),
            ...(payload.suggested_communities || []).filter(
              (sc) => !(payload.trending_communities || []).some((tc) => tc.id === sc.id),
            ),
          ];

          const mappedCommunities: Community[] = commsRaw.map((c) => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            description: c.description,
            category: (c.category?.toLowerCase() || 'civic') as CommunityCategory,
            coverImageUrl: '',
            locationLabel: c.location_label || 'Nepal',
            province: c.province || 'Bagmati Province',
            memberCount: c.member_count || 1,
            accessType: (c.visibility?.toLowerCase() === 'private' ? 'restricted' : 'public') as CommunityAccessType,
            membershipStatus: 'not_joined',
          }));

          const mappedPosts: ExplorePost[] = (payload.government_notices || []).map((notice) => ({
            id: notice.id,
            author: {
              id: notice.author?.id || 'official',
              name: notice.author?.name || 'WardWise Official / Notice',
              profileTo: notice.author?.profileTo,
              isOfficial: true,
            },
            createdAtLabel: notice.createdAtLabel || 'Recently',
            locationLabel: notice.locationLabel || 'Dhulikhel Ward 4',
            visibility: 'public',
            content: notice.body || notice.content || '',
            likeCount: 0,
            commentCount: 0,
            shareCount: 0,
            category: 'civic-roads',
            province: 'Bagmati Province',
            comments: [],
            isLiked: false,
            isSaved: false,
          }));

          const mappedTrending: TrendingDiscussion[] = (payload.trending_communities || []).slice(0, 3).map((c, idx) => ({
            id: `live-trend-${c.id || idx}`,
            topicLabel: `${c.name} · ${c.location_label || 'Nepal'}`,
            title: c.description || c.name,
            meta: `${c.member_count || 1} members`,
            category: 'civic-roads',
            province: c.province || 'Bagmati Province',
            targetTo: `/communities/${c.slug}`,
          }));

          setTrending(mappedTrending);
          setPosts(mappedPosts);
          setCommunities(mappedCommunities);
          setPeople([]);
        } catch {
          const payload = await adapter.fetchExplore();
          setTrending(payload.trending);
          setPosts(payload.posts);
          setCommunities(payload.communities);
          setPeople(payload.people);
        }
      } else {
        const payload = await adapter.fetchExplore();
        setTrending(payload.trending);
        setPosts(payload.posts);
        setCommunities(payload.communities);
        setPeople(payload.people);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Explore.');
    } finally {
      setIsLoading(false);
    }
  }, [adapter, useLiveApi]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    communities.forEach((c) => {
      if (c.province) set.add(c.province);
    });
    posts.forEach((p) => {
      if (p.province) set.add(p.province);
    });
    return Array.from(set).sort();
  }, [communities, posts]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTrending = useMemo(() => {
    return trending.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedProvince !== 'all' && item.province !== selectedProvince) return false;
      if (!normalizedQuery) return true;
      return [item.topicLabel, item.title, item.meta, item.province]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [trending, selectedCategory, selectedProvince, normalizedQuery]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (selectedCategory !== 'all' && post.category !== selectedCategory) return false;
      if (selectedProvince !== 'all' && post.province !== selectedProvince) return false;
      if (!normalizedQuery) return true;
      return [
        post.content,
        post.author.name,
        post.community?.name,
        post.locationLabel,
        post.province,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [posts, selectedCategory, selectedProvince, normalizedQuery]);

  const filteredCommunities = useMemo(() => {
    return communities.filter((community) => {
      if (
        selectedCategory !== 'all' &&
        COMMUNITY_TO_EXPLORE_CATEGORY[community.category] !== selectedCategory
      ) {
        return false;
      }
      if (selectedProvince !== 'all' && community.province !== selectedProvince) return false;
      if (!normalizedQuery) return true;
      return [
        community.name,
        community.description,
        community.locationLabel,
        community.province,
        community.category,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [communities, selectedCategory, selectedProvince, normalizedQuery]);

  const filteredPeople = useMemo(() => {
    return people.filter((person) => {
      if (selectedCategory !== 'all' && person.category !== selectedCategory) return false;
      if (selectedProvince !== 'all' && person.province !== selectedProvince) return false;
      if (!normalizedQuery) return true;
      return [person.name, person.roleLabel, person.locationLabel, person.province]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [people, selectedCategory, selectedProvince, normalizedQuery]);

  const hasActiveFilters =
    normalizedQuery.length > 0 ||
    selectedCategory !== 'all' ||
    selectedProvince !== 'all';

  const hasAnyResults =
    filteredTrending.length > 0 ||
    filteredPosts.length > 0 ||
    filteredCommunities.length > 0 ||
    filteredPeople.length > 0;

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedProvince('all');
  }, []);

  const toggleCommunityMembership = useCallback(
    async (community: Community) => {
      if (useLiveApi) {
        try {
          if (community.membershipStatus === 'joined') {
            await apiClient.post(`/communities/${community.id}/leave`);
            setCommunities((prev) =>
              prev.map((item) =>
                item.id === community.id
                  ? { ...item, membershipStatus: 'not_joined', memberCount: Math.max(0, item.memberCount - 1) }
                  : item,
              ),
            );
          } else {
            await apiClient.post(`/communities/${community.id}/join`);
            setCommunities((prev) =>
              prev.map((item) =>
                item.id === community.id
                  ? { ...item, membershipStatus: 'joined', memberCount: item.memberCount + 1 }
                  : item,
              ),
            );
          }
        } catch {
          // silently handle
        }
      } else {
        const updated = await adapter.toggleCommunityMembership(community);
        setCommunities((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
      }
    },
    [adapter, useLiveApi],
  );

  const toggleFollowPerson = useCallback((personId: string) => {
    setPeople((prev) =>
      prev.map((person) =>
        person.id === personId ? { ...person, isFollowing: !person.isFollowing } : person,
      ),
    );
  }, []);

  const toggleLikePost = useCallback((postId: string) => {
    if (useLiveApi) {
      apiClient.post(`/posts/${postId}/like`).catch(() => {});
    }
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isLiked: !post.isLiked,
              likeCount: post.isLiked ? Math.max(0, post.likeCount - 1) : post.likeCount + 1,
            }
          : post,
      ),
    );
  }, [useLiveApi]);

  const toggleSavePost = useCallback((postId: string) => {
    if (useLiveApi) {
      apiClient.post(`/posts/${postId}/save`).catch(() => {});
    }
    setPosts((prev) =>
      prev.map((post) => (post.id === postId ? { ...post, isSaved: !post.isSaved } : post)),
    );
  }, [useLiveApi]);

  const incrementSharePost = useCallback((postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, shareCount: post.shareCount + 1 } : post,
      ),
    );
  }, []);

  const addCommentToPost = useCallback(
    (postId: string, authorName: string, text: string, authorAvatarUrl?: string) => {
      if (useLiveApi) {
        apiClient.post(`/posts/${postId}/comments`, { content: text }).catch(() => {});
      }
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                commentCount: post.commentCount + 1,
                comments: [
                  ...post.comments,
                  {
                    id: `exp-comment-${Date.now()}`,
                    authorName,
                    authorAvatarUrl,
                    createdAtLabel: 'Just now',
                    text,
                  },
                ],
              }
            : post,
        ),
      );
    },
    [useLiveApi],
  );

  const value = useMemo<ExploreContextValue>(
    () => ({
      trending,
      posts,
      communities,
      people,
      filteredTrending,
      filteredPosts,
      filteredCommunities,
      filteredPeople,
      provinces,
      isLoading,
      error,
      searchQuery,
      selectedCategory,
      selectedProvince,
      hasActiveFilters,
      hasAnyResults,
      setSearchQuery,
      setSelectedCategory,
      setSelectedProvince,
      clearFilters,
      reload,
      toggleCommunityMembership,
      toggleFollowPerson,
      toggleLikePost,
      toggleSavePost,
      incrementSharePost,
      addCommentToPost,
    }),
    [
      trending,
      posts,
      communities,
      people,
      filteredTrending,
      filteredPosts,
      filteredCommunities,
      filteredPeople,
      provinces,
      isLoading,
      error,
      searchQuery,
      selectedCategory,
      selectedProvince,
      hasActiveFilters,
      hasAnyResults,
      clearFilters,
      reload,
      toggleCommunityMembership,
      toggleFollowPerson,
      toggleLikePost,
      toggleSavePost,
      incrementSharePost,
      addCommentToPost,
    ],
  );

  return <ExploreContext.Provider value={value}>{children}</ExploreContext.Provider>;
}
