import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import type { AuthUser } from '@/types/auth';
import { fetchFeedFromApi } from '@/features/home-feed/services/homeFeedApiAdapter';
import { ProfileContext, type ProfileContextValue } from './profile-context';
import { profileMockAdapter } from './services/profileMockAdapter';
import type { ProfileAdapter, ProfileTab, UpdateProfileInput, UserProfile } from './types';

export interface ProfileProviderProps {
  children: ReactNode;
  adapter?: ProfileAdapter;
}

export function ProfileProvider({
  children,
  adapter = profileMockAdapter,
}: ProfileProviderProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');

  const useLiveApi = import.meta.env.MODE !== 'test' && adapter === profileMockAdapter;

  const loadProfile = useCallback(
    async (profileId?: string) => {
      setIsLoading(true);
      setError(null);
      try {
        if (useLiveApi) {
          const isMe = !profileId;
          if (isMe && !getStoredAccessToken()) {
            setProfile(null);
            return;
          }
          let fullUser: AuthUser | null = null;
          let targetId = profileId;
          let displayName = 'WardWise User';
          let avatarUrl: string | undefined;
          let bio = '';
          let roleBadge = 'Citizen';
          let publicLocation: string | undefined;
          let joinedLabel = 'Member';

          if (isMe) {
            fullUser = await apiClient.get<AuthUser>('/users/me');
            targetId = fullUser.id;
            displayName = fullUser.full_name;
            avatarUrl = fullUser.avatar_url ?? undefined;
            bio = fullUser.bio ?? '';
            roleBadge = fullUser.role.replace(/_/g, ' ');
            publicLocation = fullUser.municipality
              ? `${fullUser.municipality}${fullUser.ward_number ? ` · Ward ${fullUser.ward_number}` : ''}`
              : undefined;
            joinedLabel = `Joined ${new Date(fullUser.created_at).getFullYear()}`;
          } else {
            const summary = await apiClient.get<{
              id: string;
              name: string;
              avatar_url?: string | null;
              role: string;
              location?: string | null;
            }>(`/users/${encodeURIComponent(profileId!)}`);
            targetId = summary.id;
            displayName = summary.name;
            avatarUrl = summary.avatar_url ?? undefined;
            roleBadge = summary.role.replace(/_/g, ' ');
            publicLocation = summary.location ?? undefined;
          }

          let userPosts: UserProfile['posts'] = [];
          try {
            const allPosts = await fetchFeedFromApi();
            userPosts = allPosts.filter((p) => p.author.id === targetId);
          } catch {
            userPosts = [];
          }

          setProfile({
            id: targetId!,
            name: displayName,
            avatarUrl,
            roleTag: roleBadge,
            bio: bio || `Signed in as ${displayName} (${roleBadge}).`,
            publicLocation,
            joinedLabel,
            followerCount: 0,
            followingCount: 0,
            isFollowing: false,
            isOwnProfile: isMe,
            posts: userPosts,
            communities: [],
            followers: [],
            savedPreviewPosts: [],
          });
          setActiveTab('posts');
        } else {
          const loaded = await adapter.fetchProfile(profileId);
          setProfile(loaded);
          setActiveTab('posts');
        }
      } catch (err) {
        setProfile(null);
        setError(err instanceof Error ? err.message : 'Unable to load profile.');
      } finally {
        setIsLoading(false);
      }
    },
    [adapter, useLiveApi],
  );

  const toggleFollowProfile = useCallback(() => {
    setProfile((prev) => {
      if (!prev || prev.isOwnProfile) return prev;
      const nextFollowing = !prev.isFollowing;
      return {
        ...prev,
        isFollowing: nextFollowing,
        followerCount: nextFollowing
          ? prev.followerCount + 1
          : Math.max(0, prev.followerCount - 1),
      };
    });
  }, []);

  const updateProfile = useCallback(
    (input: UpdateProfileInput) => {
      setProfile((prev) => {
        if (!prev || !prev.isOwnProfile) return prev;
        return {
          ...prev,
          name: input.name.trim() || prev.name,
          bio: input.bio.trim(),
          publicLocation: input.publicLocation?.trim() || undefined,
        };
      });
      if (useLiveApi) {
        void apiClient
          .patch('/users/me', {
            full_name: input.name.trim() || undefined,
            bio: input.bio.trim(),
            municipality: input.publicLocation?.trim() || undefined,
          })
          .catch(() => {});
      }
    },
    [useLiveApi],
  );

  const toggleLikePost = useCallback((postId: string) => {
    setProfile((prev) => {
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

  const toggleSavePost = useCallback((postId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId ? { ...post, isSaved: !post.isSaved } : post,
        ),
      };
    });
  }, []);

  const incrementSharePost = useCallback((postId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId ? { ...post, shareCount: post.shareCount + 1 } : post,
        ),
      };
    });
  }, []);

  const addCommentToPost = useCallback((postId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((post) =>
          post.id === postId ? { ...post, commentCount: post.commentCount + 1 } : post,
        ),
      };
    });
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      isLoading,
      error,
      activeTab,
      setActiveTab,
      loadProfile,
      toggleFollowProfile,
      updateProfile,
      toggleLikePost,
      toggleSavePost,
      incrementSharePost,
      addCommentToPost,
    }),
    [
      profile,
      isLoading,
      error,
      activeTab,
      loadProfile,
      toggleFollowProfile,
      updateProfile,
      toggleLikePost,
      toggleSavePost,
      incrementSharePost,
      addCommentToPost,
    ],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}
