import type { SavedCollection, SavedPostItem, SavedPostsAdapter, SavedPostsPayload } from '../types';

/**
 * Isolated mock adapter for Saved Posts until Person 4's backend API is connected.
 * Unsave actions and new collections exist in session state only and do not persist across reloads.
 */
const INITIAL_COLLECTIONS: SavedCollection[] = [
  { id: 'civic-roads', name: 'Civic & Roads' },
  { id: 'local-transit', name: 'Local Transit' },
  { id: 'ku-notices', name: 'KU Notices' },
];

const INITIAL_SAVED_ITEMS: SavedPostItem[] = [
  {
    id: 'saved-1',
    collectionId: 'civic-roads',
    collectionName: 'Civic & Roads',
    savedAtLabel: 'Saved 1h ago',
    originalTo: '/',
    post: {
      id: 'post-nepal-1',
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
      locationLabel: 'Dhulikhel Ward 4',
      visibility: 'public',
      content:
        'Sharing a morning traffic and roadworks update for commuters heading toward Banepa and Kathmandu.',
      media: {
        type: 'image',
        url: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=900&q=80',
        alt: 'Dhulikhel municipal road repair',
        variant: 'compact-left',
        categoryLabel: 'Civic & Roads',
        headline: 'Dhulikhel Ward 4 asphalt patching & retaining wall repair',
        summary: 'Single-lane alternating traffic is active until 4:00 PM today.',
      },
      likeCount: 184,
      commentCount: 32,
      shareCount: 14,
      isLiked: false,
      isSaved: true,
    },
  },
  {
    id: 'saved-2',
    collectionId: 'local-transit',
    collectionName: 'Local Transit',
    savedAtLabel: 'Saved 3h ago',
    originalTo: '/',
    post: {
      id: 'post-nepal-2',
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
      locationLabel: 'Patan, Lalitpur',
      visibility: 'public',
      content:
        'Morning electric bus service on the Lagankhel–Ratnapark route ran every 12 minutes today. Much quieter commute across the ring road.',
      media: {
        type: 'image',
        url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=900&q=80',
        alt: 'Kathmandu Valley electric bus',
        variant: 'compact-left',
        categoryLabel: 'Local Transit',
        headline: 'Lagankhel–Ratnapark electric bus 12-minute morning schedule',
        summary: 'Consistent morning headways across Lalitpur and Kathmandu ring road stops.',
      },
      likeCount: 126,
      commentCount: 19,
      shareCount: 7,
      isLiked: false,
      isSaved: true,
    },
  },
  {
    id: 'saved-3',
    collectionId: 'ku-notices',
    collectionName: 'KU Notices',
    savedAtLabel: 'Saved Yesterday',
    originalTo: '/communities',
    post: {
      id: 'post-ku-1',
      author: {
        id: 'user-nirmala',
        name: 'Nirmala Poudel',
        profileTo: '/profile',
      },
      community: {
        id: 'comm-ku',
        name: 'KU Students Community',
        to: '/communities',
      },
      createdAtLabel: 'Yesterday',
      locationLabel: '28 Kilo, Dhulikhel',
      visibility: 'community',
      content:
        'Updated winter shuttle departure timetable between 28 Kilo campus and Banepa bus park is posted for semester exam week.',
      likeCount: 68,
      commentCount: 11,
      shareCount: 9,
      isLiked: true,
      isSaved: true,
    },
  },
  {
    id: 'saved-4',
    collectionId: 'civic-roads',
    collectionName: 'Civic & Roads',
    savedAtLabel: 'Saved 2d ago',
    originalTo: '/',
    post: {
      id: 'post-civic-4',
      author: {
        id: 'user-ramesh',
        name: 'Ramesh Adhikari',
        profileTo: '/profile/user-ramesh',
      },
      community: {
        id: 'comm-nepal-civic',
        name: 'Nepal Civic Forum',
        to: '/communities',
      },
      createdAtLabel: '2d',
      visibility: 'public',
      content:
        'Checklist for submitting municipal drainage and streetlight maintenance requests with clear ward photo documentation.',
      likeCount: 95,
      commentCount: 16,
      shareCount: 22,
      isLiked: false,
      isSaved: true,
    },
  },
];

export const savedPostsMockAdapter: SavedPostsAdapter = {
  isMock: true,

  async fetchSavedPosts(): Promise<SavedPostsPayload> {
    return {
      items: INITIAL_SAVED_ITEMS.map((item) => ({
        ...item,
        post: { ...item.post },
      })),
      collections: INITIAL_COLLECTIONS.map((collection) => ({ ...collection })),
    };
  },
};
