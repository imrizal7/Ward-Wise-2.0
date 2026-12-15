import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { ROUTES } from '@/app/routes';
import { AppLayout } from '@/components/layout';
import { resetCommunitiesMockStore, type Community } from '@/features/communities';
import {
  ConnectedExploreRightSidebar,
  ExplorePage,
  ExploreProvider,
  exploreMockAdapter,
  resetExploreMockStore,
  type ExploreAdapter,
  type ExplorePerson,
  type ExplorePost,
  type TrendingDiscussion,
} from '@/features/explore';
import type { UserSummary } from '@/types/common';

const TEST_COMMUNITIES: Community[] = [
  {
    id: 'comm-kathmandu-valley',
    slug: 'kathmandu-valley-updates',
    name: 'Kathmandu Valley Updates',
    description: 'Transit updates and civic notices across Kathmandu.',
    category: 'local',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Kathmandu, Lalitpur & Bhaktapur',
    province: 'Bagmati Province',
    memberCount: 12900,
    postsPerDay: 54,
    accessType: 'public',
    membershipStatus: 'joined',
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

const TEST_POSTS: ExplorePost[] = [
  {
    id: 'exp-post-1',
    author: {
      id: 'user-1',
      name: 'Test Contributor',
      profileTo: '/profile',
    },
    createdAtLabel: '1h ago',
    locationLabel: 'Kathmandu',
    visibility: 'public',
    content: 'Open-access air quality sensor readings across Kathmandu Valley.',
    likeCount: 218,
    commentCount: 4,
    shareCount: 12,
    isLiked: false,
    isSaved: false,
    category: 'civic-roads',
    province: 'Bagmati Province',
    comments: [],
  },
  {
    id: 'exp-post-2',
    author: {
      id: 'user-2',
      name: 'Pokhara Volunteer',
      profileTo: '/profile',
    },
    createdAtLabel: '2h ago',
    locationLabel: 'Pokhara, Kaski',
    visibility: 'public',
    content: 'Phewa northern inlet cleanup volunteers removed 300kg of waste today.',
    likeCount: 95,
    commentCount: 2,
    shareCount: 8,
    isLiked: false,
    isSaved: false,
    category: 'environment',
    province: 'Gandaki Province',
    comments: [],
  },
  {
    id: 'exp-post-3',
    author: {
      id: 'user-3',
      name: 'Heritage Society',
      profileTo: '/profile',
    },
    createdAtLabel: '3h ago',
    locationLabel: 'Patan, Lalitpur',
    visibility: 'public',
    content: 'Restoration of traditional stone spouts in Patan progressing well.',
    likeCount: 140,
    commentCount: 5,
    shareCount: 11,
    isLiked: false,
    isSaved: false,
    category: 'heritage-culture',
    province: 'Bagmati Province',
    comments: [],
  },
];

const TEST_PEOPLE: ExplorePerson[] = [
  {
    id: 'user-sunita',
    name: 'Sunita Lama',
    roleLabel: 'Civic volunteer',
    locationLabel: 'Kathmandu',
    province: 'Bagmati Province',
    category: 'civic-roads',
    profileTo: `${ROUTES.profile}/user-sunita`,
    isFollowing: false,
  },
];

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderExplore(adapter: ExploreAdapter = exploreMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <ExploreProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedExploreRightSidebar />}
          >
            <ExplorePage currentUser={TEST_USER} />
          </AppLayout>
        </ExploreProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Explore Feature (Phase 3)', () => {
  beforeEach(() => {
    resetCommunitiesMockStore(TEST_COMMUNITIES);
    resetExploreMockStore(TEST_TRENDING, TEST_POSTS, TEST_PEOPLE);
  });

  it('renders loading state and then trending discussions, communities, people, and posts', async () => {
    renderExplore();

    expect(screen.getByLabelText('Loading explore')).toBeInTheDocument();

    expect(
      await screen.findByText('Dhulikhel Ward Road Maintenance & Widening Schedule'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Discover communities')).toBeInTheDocument();
    expect(screen.getByLabelText('Discover people')).toBeInTheDocument();
    expect(screen.getByLabelText('Popular posts')).toBeInTheDocument();
    expect(screen.getByText(/open-access air quality sensor readings/i)).toBeInTheDocument();
  });

  it('filters trending, communities, people, and posts by search query and clears search', async () => {
    renderExplore();
    await screen.findByLabelText('Popular posts');

    const searchInput = screen.getByPlaceholderText(/search topics, districts, wards/i);
    fireEvent.change(searchInput, { target: { value: 'Pokhara' } });

    const postsSection = screen.getByLabelText('Popular posts');
    expect(within(postsSection).getByText(/Phewa northern inlet cleanup/i)).toBeInTheDocument();
    expect(
      within(postsSection).queryByText(/open-access air quality sensor readings/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(
      within(screen.getByLabelText('Popular posts')).getByText(
        /open-access air quality sensor readings/i,
      ),
    ).toBeInTheDocument();
  });

  it('filters by category pills and province selector, and supports no-results reset', async () => {
    renderExplore();
    await screen.findByLabelText('Popular posts');

    fireEvent.click(screen.getByRole('button', { name: 'Environment' }));
    const postsSection = screen.getByLabelText('Popular posts');
    expect(within(postsSection).getByText(/Phewa northern inlet cleanup/i)).toBeInTheDocument();
    expect(
      within(postsSection).queryByText(/traditional stone spouts/i),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by province'), {
      target: { value: 'Madhesh Province' },
    });
    expect(screen.getByText('No matching Explore results')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(
      within(screen.getByLabelText('Popular posts')).getByText(/traditional stone spouts/i),
    ).toBeInTheDocument();
  });

  it('links communities to /communities/:slug and people to /profile/:id, and supports post interactions', async () => {
    renderExplore();
    await screen.findByLabelText('Discover communities');

    const communitiesCard = screen.getByLabelText('Discover communities');
    const communityLinks = within(communitiesCard).getAllByRole('link', {
      name: /Kathmandu Valley Updates/i,
    });
    expect(communityLinks[0]).toHaveAttribute(
      'href',
      `${ROUTES.communities}/kathmandu-valley-updates`,
    );

    const peopleCard = screen.getByLabelText('Discover people');
    const personLink = within(peopleCard).getByRole('link', { name: /Sunita Lama/i });
    expect(personLink).toHaveAttribute('href', `${ROUTES.profile}/user-sunita`);

    // Like post
    const postsSection = screen.getByLabelText('Popular posts');
    const likeBtn = within(postsSection).getAllByRole('button', { name: /like ·/i })[0];
    expect(likeBtn).toHaveTextContent('Like · 218');
    fireEvent.click(likeBtn);
    expect(likeBtn).toHaveTextContent('Like · 219');

    // Follow person
    const followBtn = within(peopleCard).getAllByRole('button', { name: 'Follow' })[0];
    fireEvent.click(followBtn);
    expect(within(peopleCard).getAllByRole('button', { name: 'Following' }).length).toBeGreaterThan(
      0,
    );
  });

  it('handles empty dataset and error state with retry', async () => {
    const emptyAdapter: ExploreAdapter = {
      isMock: true,
      fetchExplore: vi.fn().mockResolvedValue({
        trending: [],
        posts: [],
        communities: [],
        people: [],
      }),
      toggleCommunityMembership: exploreMockAdapter.toggleCommunityMembership,
    };

    const { unmount } = renderExplore(emptyAdapter);
    expect(await screen.findByText('Nothing to explore yet')).toBeInTheDocument();
    unmount();

    const fetchExplore = vi
      .fn()
      .mockRejectedValueOnce(new Error('Explore feed unavailable'))
      .mockImplementationOnce(() => exploreMockAdapter.fetchExplore());

    const flakyAdapter: ExploreAdapter = {
      isMock: true,
      fetchExplore,
      toggleCommunityMembership: exploreMockAdapter.toggleCommunityMembership,
    };

    renderExplore(flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Explore feed unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Popular posts')).toBeInTheDocument();
    });
  });
});
