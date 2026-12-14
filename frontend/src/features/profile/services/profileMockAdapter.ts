import type { ProfileAdapter, UserProfile } from '../types';

/**
 * Isolated mock adapter for Profile until Person 4's backend API is connected.
 * Contains multiple sample profiles so /profile and /profile/:id are genuinely data-driven.
 * Location is optional and public-level only (no private home address).
 */
const PROFILES: Record<string, UserProfile> = {
  'user-sita': {
    id: 'user-sita',
    name: 'Sita Gurung',
    coverUrl:
      'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=1200&q=80',
    publicLocation: 'Dhulikhel, Kavre',
    bio: 'Community organizer & civic volunteer in Dhulikhel. Tracking local roads, water supply schedules, and KU student initiatives.',
    joinedLabel: 'Joined 2024',
    roleTag: 'Civic Volunteer',
    followerCount: 412,
    followingCount: 186,
    isOwnProfile: true,
    isFollowing: false,
    posts: [
      {
        id: 'profile-post-1',
        author: { id: 'user-sita', name: 'Sita Gurung', profileTo: '/profile/user-sita' },
        createdAtLabel: 'Yesterday',
        locationLabel: 'Dhulikhel',
        visibility: 'public',
        content:
          'Thank you to everyone who joined the community compost workshop this morning. Notes and municipal collection days are pinned in Dhulikhel Community.',
        likeCount: 74,
        commentCount: 12,
        shareCount: 4,
        isLiked: false,
        isSaved: false,
      },
      {
        id: 'profile-post-2',
        author: { id: 'user-sita', name: 'Sita Gurung', profileTo: '/profile/user-sita' },
        community: {
          id: 'comm-dhulikhel',
          name: 'Dhulikhel Community',
          to: '/communities/dhulikhel',
        },
        createdAtLabel: '3d',
        visibility: 'community',
        content:
          'Uploaded the updated ward drinking water timing table for morning and evening distribution.',
        likeCount: 51,
        commentCount: 8,
        shareCount: 11,
        isLiked: true,
        isSaved: true,
      },
    ],
    communities: [
      {
        id: 'comm-dhulikhel',
        name: 'Dhulikhel Community',
        roleLabel: 'Moderator',
        memberCountLabel: '4.2k members',
        to: '/communities/dhulikhel',
      },
      {
        id: 'comm-kathmandu',
        name: 'Kathmandu Valley Updates',
        roleLabel: 'Member',
        memberCountLabel: '12.9k members',
        to: '/communities/kathmandu-valley',
      },
    ],
    followers: [
      {
        id: 'user-ramesh',
        name: 'Ramesh Adhikari',
        subtitle: 'Kavre · Civic & Roads',
        profileTo: '/profile/user-ramesh',
      },
      {
        id: 'user-anjali',
        name: 'Anjali Tamang',
        subtitle: 'Lalitpur · Transit Contributor',
        profileTo: '/profile/user-anjali',
      },
    ],
    savedPreviewPosts: [
      {
        id: 'profile-saved-preview-1',
        author: {
          id: 'user-ramesh',
          name: 'Ramesh Adhikari',
          profileTo: '/profile/user-ramesh',
        },
        community: {
          id: 'comm-dhulikhel',
          name: 'Dhulikhel Community',
          to: '/communities/dhulikhel',
        },
        createdAtLabel: '1h',
        locationLabel: 'Dhulikhel',
        visibility: 'public',
        content:
          'Dhulikhel Ward 4 asphalt patching & retaining wall repair near hospital turnoff.',
        likeCount: 184,
        commentCount: 32,
        shareCount: 14,
        isLiked: false,
        isSaved: true,
      },
    ],
  },
  'user-ramesh': {
    id: 'user-ramesh',
    name: 'Ramesh Adhikari',
    coverUrl:
      'https://images.unsplash.com/photo-1585016495481-91613a3ab1bc?auto=format&fit=crop&w=1200&q=80',
    publicLocation: 'Kavrepalanchok',
    bio: 'Civil engineer sharing highway maintenance updates, drainage reviews, and commuter advisories across Bagmati Province.',
    joinedLabel: 'Joined 2023',
    roleTag: 'Infrastructure Contributor',
    followerCount: 685,
    followingCount: 140,
    isOwnProfile: false,
    isFollowing: true,
    posts: [
      {
        id: 'ramesh-post-1',
        author: {
          id: 'user-ramesh',
          name: 'Ramesh Adhikari',
          profileTo: '/profile/user-ramesh',
        },
        community: {
          id: 'comm-dhulikhel',
          name: 'Dhulikhel Community',
          to: '/communities/dhulikhel',
        },
        createdAtLabel: '1h',
        locationLabel: 'Dhulikhel',
        visibility: 'public',
        content:
          'Sharing a morning traffic and roadworks update for commuters heading toward Banepa and Kathmandu.',
        likeCount: 184,
        commentCount: 32,
        shareCount: 14,
        isLiked: false,
        isSaved: true,
      },
    ],
    communities: [
      {
        id: 'comm-dhulikhel',
        name: 'Dhulikhel Community',
        roleLabel: 'Member',
        memberCountLabel: '4.2k members',
        to: '/communities/dhulikhel',
      },
    ],
    followers: [
      {
        id: 'user-sita',
        name: 'Sita Gurung',
        subtitle: 'Dhulikhel, Kavre',
        profileTo: '/profile/user-sita',
      },
    ],
    savedPreviewPosts: [],
  },
  'user-anjali': {
    id: 'user-anjali',
    name: 'Anjali Tamang',
    bio: 'Public transit commuter and urban mobility researcher tracking electric bus routes in the Kathmandu Valley.',
    joinedLabel: 'Joined 2024',
    roleTag: 'Transit Advocate',
    followerCount: 520,
    followingCount: 210,
    isOwnProfile: false,
    isFollowing: false,
    posts: [
      {
        id: 'anjali-post-1',
        author: {
          id: 'user-anjali',
          name: 'Anjali Tamang',
          profileTo: '/profile/user-anjali',
        },
        community: {
          id: 'comm-kathmandu',
          name: 'Kathmandu Valley Updates',
          to: '/communities/kathmandu-valley',
        },
        createdAtLabel: '3h',
        locationLabel: 'Lalitpur',
        visibility: 'public',
        content:
          'Morning electric bus service on the Lagankhel–Ratnapark route ran every 12 minutes today.',
        likeCount: 126,
        commentCount: 19,
        shareCount: 7,
        isLiked: false,
        isSaved: false,
      },
    ],
    communities: [
      {
        id: 'comm-kathmandu',
        name: 'Kathmandu Valley Updates',
        roleLabel: 'Member',
        memberCountLabel: '12.9k members',
        to: '/communities/kathmandu-valley',
      },
    ],
    followers: [],
    savedPreviewPosts: [],
  },
};

export const DEFAULT_PROFILE_ID = 'user-sita';

export const profileMockAdapter: ProfileAdapter = {
  isMock: true,

  async fetchProfile(profileId?: string): Promise<UserProfile> {
    const resolvedId = profileId || DEFAULT_PROFILE_ID;
    const found = PROFILES[resolvedId];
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
