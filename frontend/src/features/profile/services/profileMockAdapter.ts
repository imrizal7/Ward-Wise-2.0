import type { ProfileAdapter, UserProfile } from '../types';

/**
 * Isolated mock adapter for Profile.
 * Real user profiles are loaded dynamically via the backend API.
 */
let profilesStore: Record<string, UserProfile> = {};
let defaultProfileIdStore = '';

export const DEFAULT_PROFILE_ID = '';

export function resetProfileMockStore(
  profiles: Record<string, UserProfile> = {},
  defaultId = '',
): void {
  profilesStore = { ...profiles };
  defaultProfileIdStore = defaultId;
}

export const profileMockAdapter: ProfileAdapter = {
  isMock: true,

  async fetchProfile(profileId?: string): Promise<UserProfile> {
    const resolvedId = profileId || defaultProfileIdStore || DEFAULT_PROFILE_ID;
    const found = resolvedId ? profilesStore[resolvedId] : null;
    if (!found) {
      throw new Error(`Profile "${resolvedId}" was not found.`);
    }
    return {
      ...found,
      posts: found.posts.map((post) => ({ ...post })),
      communities: found.communities.map((c) => ({ ...c })),
      followers: found.followers.map((f) => ({ ...f })),
      savedPreviewPosts: found.savedPreviewPosts.map((p) => ({ ...p })),
    };
  },
};
