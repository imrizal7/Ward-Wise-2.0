import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { AppLayout } from '@/components/layout';
import {
  ConnectedProfileRightSidebar,
  ProfilePage,
  ProfileProvider,
  profileMockAdapter,
  resetProfileMockStore,
  type ProfileAdapter,
  type UserProfile,
} from '@/features/profile';
import {
  ConnectedSavedPostsRightSidebar,
  SavedPostsPage,
  SavedPostsProvider,
  savedPostsMockAdapter,
  resetSavedPostsMockStore,
  type SavedCollection,
  type SavedPostItem,
  type SavedPostsAdapter,
} from '@/features/saved-posts';
import type { UserSummary } from '@/types/common';

const TEST_PROFILES: Record<string, UserProfile> = {
  'user-sita': {
    id: 'user-sita',
    name: 'Sita Gurung',
    coverUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    publicLocation: 'Dhulikhel, Kavre',
    bio: 'Community organizer & civic volunteer in Dhulikhel.',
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
        content: 'Thank you to everyone who joined the community compost workshop.',
        likeCount: 74,
        commentCount: 12,
        shareCount: 4,
        isLiked: false,
        isSaved: false,
      },
    ],
    communities: [],
    followers: [],
    savedPreviewPosts: [],
  },
  'user-ramesh': {
    id: 'user-ramesh',
    name: 'Ramesh Adhikari',
    coverUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    publicLocation: 'Kavrepalanchok',
    bio: 'Civil engineer sharing highway maintenance updates.',
    joinedLabel: 'Joined 2023',
    roleTag: 'Infrastructure Contributor',
    followerCount: 685,
    followingCount: 140,
    isOwnProfile: false,
    isFollowing: true,
    posts: [],
    communities: [],
    followers: [],
    savedPreviewPosts: [],
  },
  'user-anjali': {
    id: 'user-anjali',
    name: 'Anjali Tamang',
    bio: 'Public transit commuter and urban mobility researcher.',
    joinedLabel: 'Joined 2024',
    roleTag: 'Transit Advocate',
    followerCount: 520,
    followingCount: 210,
    isOwnProfile: false,
    isFollowing: false,
    posts: [],
    communities: [],
    followers: [],
    savedPreviewPosts: [],
  },
};

const TEST_COLLECTIONS: SavedCollection[] = [
  { id: 'civic-roads', name: 'Civic & Roads' },
  { id: 'local-transit', name: 'Local Transit' },
  { id: 'ku-notices', name: 'KU Notices' },
];

const TEST_SAVED_ITEMS: SavedPostItem[] = [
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
      createdAtLabel: '1h',
      locationLabel: 'Dhulikhel Ward 4',
      visibility: 'public',
      content: 'Sharing a morning traffic and roadworks update for commuters.',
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
      createdAtLabel: '3h',
      locationLabel: 'Patan, Lalitpur',
      visibility: 'public',
      content: 'Morning electric bus service on the Lagankhel route.',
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
      createdAtLabel: 'Yesterday',
      locationLabel: '28 Kilo, Dhulikhel',
      visibility: 'community',
      content: 'Updated winter shuttle departure timetable.',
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
      createdAtLabel: '2d',
      visibility: 'public',
      content: 'Checklist for submitting municipal drainage requests.',
      likeCount: 95,
      commentCount: 16,
      shareCount: 22,
      isLiked: false,
      isSaved: true,
    },
  },
];

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderProfileRoute(initialEntry: string, adapter: ProfileAdapter = profileMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ProfileProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedProfileRightSidebar />}
          >
            <Routes>
              <Route path="/profile" element={<ProfilePage currentUser={TEST_USER} />} />
              <Route path="/profile/:id" element={<ProfilePage currentUser={TEST_USER} />} />
            </Routes>
          </AppLayout>
        </ProfileProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

function renderSavedPostsRoute(adapter: SavedPostsAdapter = savedPostsMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/saved']}>
        <SavedPostsProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedSavedPostsRightSidebar />}
          >
            <SavedPostsPage currentUser={TEST_USER} />
          </AppLayout>
        </SavedPostsProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Profile Feature (Phase 3)', () => {
  beforeEach(() => {
    resetProfileMockStore(TEST_PROFILES, 'user-sita');
    resetSavedPostsMockStore(TEST_SAVED_ITEMS, TEST_COLLECTIONS);
  });
  it('renders data-driven profile for /profile/:id with optional location and no messaging button', async () => {
    renderProfileRoute('/profile/user-anjali');

    expect(screen.getByLabelText('Loading profile')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Anjali Tamang' })).toBeInTheDocument();

    // Optional location omitted cleanly for Anjali
    expect(screen.getByText('520 followers · 210 following')).toBeInTheDocument();
    expect(screen.getByLabelText('Anjali Tamang cover banner')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /message/i })).not.toBeInTheDocument();

    // Follow toggle updates follower count
    fireEvent.click(screen.getByRole('button', { name: /^follow$/i }));
    expect(screen.getByRole('button', { name: /^following$/i })).toBeInTheDocument();
    expect(screen.getByText('521 followers · 210 following')).toBeInTheDocument();

    // Switch tabs
    fireEvent.click(screen.getByRole('tab', { name: 'Saved' }));
    expect(screen.getByText('Saved posts are private')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Followers' }));
    expect(screen.getByText('No public followers listed yet.')).toBeInTheDocument();
  });

  it('supports editing own profile and interacting with profile posts', async () => {
    renderProfileRoute('/profile');
    expect(await screen.findByRole('heading', { name: 'Sita Gurung' })).toBeInTheDocument();

    // Edit profile in session state
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    const nameInput = screen.getByLabelText('Display name');
    fireEvent.change(nameInput, { target: { value: 'Sita G. Updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('heading', { name: 'Sita G. Updated' })).toBeInTheDocument();

    // Like post using shared PostCard
    fireEvent.click(screen.getByRole('button', { name: /like · 74/i }));
    expect(screen.getByRole('button', { name: /like · 75/i })).toBeInTheDocument();
  });

  it('shows profile error state and recovers on retry', async () => {
    const fetchProfile = vi
      .fn()
      .mockRejectedValueOnce(new Error('Profile service unavailable'))
      .mockImplementationOnce((id) => profileMockAdapter.fetchProfile(id));

    renderProfileRoute('/profile/user-ramesh', { isMock: true, fetchProfile });

    expect(await screen.findByRole('alert')).toHaveTextContent('Profile service unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ramesh Adhikari' })).toBeInTheDocument();
    });
  });
});

describe('Saved Posts Feature (Phase 3)', () => {
  it('renders saved posts using PostCard, filters by collection & search, opens original, and unsaves', async () => {
    renderSavedPostsRoute();

    expect(screen.getByLabelText('Loading saved posts')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Saved Posts' })).toBeInTheDocument();
    expect(screen.getAllByText('Saved in Civic & Roads')).toHaveLength(2);
    expect(screen.getByText('Saved in Local Transit')).toBeInTheDocument();

    // Filter by collection tab
    fireEvent.click(screen.getByRole('tab', { name: /local transit/i }));
    expect(screen.queryByText('Saved in Civic & Roads')).not.toBeInTheDocument();
    expect(screen.getByText('Saved in Local Transit')).toBeInTheDocument();

    // Open original post dialog and close with Escape key
    fireEvent.click(screen.getByRole('button', { name: 'View original' }));
    expect(screen.getByRole('dialog', { name: 'Original post details' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Unsave item
    fireEvent.click(screen.getByRole('button', { name: /^saved$/i }));
    expect(screen.getByText('No saved posts match this filter')).toBeInTheDocument();

    // Reset filters
    fireEvent.click(screen.getByRole('button', { name: 'Show all saved posts' }));
    expect(screen.getByText('All Saved (3)')).toBeInTheDocument();

    // Search filter
    const searchInput = screen.getByPlaceholderText('Filter saved posts...');
    fireEvent.change(searchInput, { target: { value: 'shuttle' } });
    expect(screen.getByText('Saved in KU Notices')).toBeInTheDocument();
    expect(screen.queryByText('Saved in Civic & Roads')).not.toBeInTheDocument();
  });

  it('creates a new collection in sidebar and supports dark theme', async () => {
    document.documentElement.classList.remove('dark');
    renderSavedPostsRoute();
    await screen.findByRole('heading', { name: 'Saved Posts' });

    fireEvent.click(screen.getByRole('button', { name: 'New Collection' }));
    fireEvent.change(screen.getByPlaceholderText('Collection name...'), {
      target: { value: 'Water Supply' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByRole('tab', { name: /water supply \(0\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('shows saved posts error state and recovers on retry', async () => {
    const fetchSavedPosts = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch bookmarks'))
      .mockImplementationOnce(() => savedPostsMockAdapter.fetchSavedPosts());

    renderSavedPostsRoute({ isMock: true, fetchSavedPosts });

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to fetch bookmarks');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getAllByText('Saved in Civic & Roads')).toHaveLength(2);
    });
  });
});
