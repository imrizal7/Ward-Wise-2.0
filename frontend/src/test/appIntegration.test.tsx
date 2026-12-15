import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/App';
import { ThemeProvider } from '@/app/ThemeProvider';
import { AuthContext } from '@/features/auth';
import {
  CommunitiesProvider,
  resetCommunitiesMockStore,
  type Community,
} from '@/features/communities';
import {
  EventsProvider,
  resetEventsMockStore,
  type WardEvent,
} from '@/features/events';
import {
  ExploreProvider,
  resetExploreMockStore,
  type ExplorePerson,
  type ExplorePost,
  type TrendingDiscussion,
} from '@/features/explore';
import { HomeFeedProvider } from '@/features/home-feed';
import { NotificationsProvider } from '@/features/notifications';
import {
  ProfileProvider,
  resetProfileMockStore,
  type UserProfile,
} from '@/features/profile';
import { SavedPostsProvider } from '@/features/saved-posts';
import type { AuthContextValue } from '@/types/auth';

const TEST_COMMUNITIES: Community[] = [
  {
    id: 'comm-pokhara-lakes',
    slug: 'pokhara-phewa-conservation',
    name: 'Pokhara & Phewa Conservation',
    description: 'Environmental initiatives in Kaski.',
    category: 'environment',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Pokhara, Kaski',
    province: 'Gandaki Province',
    memberCount: 5600,
    postsPerDay: 23,
    accessType: 'public',
    membershipStatus: 'not_joined',
  },
  {
    id: 'comm-dhulikhel',
    slug: 'dhulikhel-community',
    name: 'Dhulikhel Community',
    description: 'Local municipal announcements and ward updates for Dhulikhel residents.',
    category: 'local',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Dhulikhel, Kavrepalanchok',
    province: 'Bagmati Province',
    memberCount: 4280,
    postsPerDay: 38,
    accessType: 'public',
    membershipStatus: 'joined',
  },
];

const TEST_EXTRAS: Record<string, any> = {
  'pokhara-phewa-conservation': {
    posts: [],
    announcements: [],
    members: [],
    events: [],
    rules: ['Be respectful and factual.'],
  },
  'dhulikhel-community': {
    posts: [],
    announcements: [],
    members: [],
    events: [],
    rules: ['Be respectful and factual.'],
  },
};

const TEST_EVENTS: WardEvent[] = [
  {
    id: 'ev-1',
    slug: 'dhulikhel-trail-cleanup',
    title: 'Dhulikhel Community Winter Meetup & Ward 4 Trail Cleanup',
    description: 'Annual winter trail clearing and meetup.',
    coverImageUrl: '',
    isFeatured: true,
    category: 'environment',
    dateIso: '2026-12-20',
    day: '20',
    month: 'Dec',
    startTime: '08:00 AM',
    endTime: '12:00 PM',
    venue: 'Dhulikhel Bazaar Chowk',
    locationLabel: 'Dhulikhel, Kavrepalanchok',
    province: 'Bagmati Province',
    organizerName: 'Ward 4 Community Committee',
    organizerRole: 'Host',
    goingCount: 64,
    interestedCount: 118,
    rsvpStatus: 'going',
  },
];

const TEST_TRENDING: TrendingDiscussion[] = [
  {
    id: 'tr-1',
    topicLabel: 'Civic & Governance',
    title: 'Dhulikhel Ward Road Maintenance & Widening Schedule',
    meta: '42 posts',
    category: 'civic-roads',
    province: 'Bagmati Province',
    targetTo: '/explore',
  },
];

const TEST_POSTS: ExplorePost[] = [];
const TEST_PEOPLE: ExplorePerson[] = [];

const TEST_PROFILES: Record<string, UserProfile> = {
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
};

const TEST_AUTH_VALUE: AuthContextValue = {
  user: {
    id: 'user-sita',
    email: 'sita@wardwise.np',
    username: 'sita_gurung',
    full_name: 'Sita Gurung',
    role: 'citizen',
    is_active: true,
    is_verified: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  isAuthenticated: true,
  isLoading: false,
  error: null,
  login: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
  clearError: vi.fn(),
};

function renderIntegratedApp(initialPath = '/') {
  return render(
    <ThemeProvider>
      <AuthContext.Provider value={TEST_AUTH_VALUE}>
        <MemoryRouter initialEntries={[initialPath]}>
          <HomeFeedProvider>
            <CommunitiesProvider>
              <ExploreProvider>
                <EventsProvider>
                  <ProfileProvider>
                    <SavedPostsProvider>
                      <NotificationsProvider>
                        <AppRoutes />
                      </NotificationsProvider>
                    </SavedPostsProvider>
                  </ProfileProvider>
                </EventsProvider>
              </ExploreProvider>
            </CommunitiesProvider>
          </HomeFeedProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>,
  );
}

describe('WardWise Frontend Integration', () => {
  beforeEach(() => {
    resetCommunitiesMockStore(TEST_COMMUNITIES, TEST_EXTRAS);
    resetEventsMockStore(TEST_EVENTS);
    resetExploreMockStore(TEST_TRENDING, TEST_POSTS, TEST_PEOPLE);
    resetProfileMockStore(TEST_PROFILES, 'user-ramesh');
  });

  it('navigates between Home, Communities, Community Detail, Explore, and Events', async () => {
    renderIntegratedApp('/');

    // Home Feed renders clean empty state by default
    expect(await screen.findByText('No community posts yet')).toBeInTheDocument();
    expect(screen.getByLabelText('Next Events')).toBeInTheDocument();

    // Navigate to Communities Discovery via TopNav
    const communitiesNav = screen.getAllByRole('link', { name: 'Communities' })[0];
    fireEvent.click(communitiesNav);
    expect(await screen.findByRole('heading', { name: 'Discover Communities' })).toBeInTheDocument();

    // Navigate to Community Detail via card link
    const communityCard = (await screen.findByText('Pokhara & Phewa Conservation')).closest('article')!;
    const detailLink = within(communityCard).getByText('Pokhara & Phewa Conservation');
    fireEvent.click(detailLink);
    expect(
      await screen.findByRole('heading', { name: 'Pokhara & Phewa Conservation' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('About this community')).toBeInTheDocument();

    // Navigate to Explore
    const exploreNav = screen.getAllByRole('link', { name: 'Explore' })[0];
    fireEvent.click(exploreNav);
    expect(await screen.findByRole('heading', { name: 'Explore Nepal' })).toBeInTheDocument();
    expect(screen.getByLabelText('Browse by location')).toBeInTheDocument();

    // Navigate to Events
    const eventsNav = screen.getAllByRole('link', { name: 'Events' })[0];
    fireEvent.click(eventsNav);
    expect(
      await screen.findByRole('heading', { name: 'Local & Community Events' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Your upcoming events')).toBeInTheDocument();

    // Verify excluded features are absent
    expect(screen.queryByText('Marketplace')).not.toBeInTheDocument();
    expect(screen.queryByText('Stories')).not.toBeInTheDocument();
  });

  it('preserves Profile (/profile/:id), Saved Posts (/saved), and Notifications (/notifications) routes', async () => {
    const { unmount } = renderIntegratedApp('/profile/user-ramesh');
    expect(await screen.findByRole('heading', { name: 'Ramesh Adhikari' })).toBeInTheDocument();
    unmount();

    const savedRender = renderIntegratedApp('/saved');
    expect(await screen.findByRole('heading', { name: 'Saved Posts' })).toBeInTheDocument();
    savedRender.unmount();

    renderIntegratedApp('/notifications');
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('resolves legacy Person 1 community slug aliases to Community Detail', async () => {
    renderIntegratedApp('/communities/dhulikhel');
    expect(await screen.findByRole('heading', { name: 'Dhulikhel Community' })).toBeInTheDocument();
  });

  it('renders Person 3 integrated routes: Public Notices, Notice Detail, Gemini Insights, and Hello Sarkar', async () => {
    const noticesRender = renderIntegratedApp('/notices');
    expect(await screen.findByText('Public Government Notices')).toBeInTheDocument();
    expect(await screen.findByText('No matching government notices found')).toBeInTheDocument();
    noticesRender.unmount();

    const geminiRender = renderIntegratedApp('/gemini-insights');
    expect(await screen.findByRole('heading', { name: 'Gemini Insights' })).toBeInTheDocument();
    geminiRender.unmount();

    const helloSarkarRender = renderIntegratedApp('/hello-sarkar/post-test-101');
    expect(await screen.findByText('Prepare Grievance for Hello Sarkar')).toBeInTheDocument();
    helloSarkarRender.unmount();
  });
});
