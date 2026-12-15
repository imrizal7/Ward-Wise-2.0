import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { ROUTES } from '@/app/routes';
import { AppLayout } from '@/components/layout';
import {
  CommunitiesProvider,
  CommunityDetailPage,
  ConnectedCommunityDetailRightSidebar,
  communitiesMockAdapter,
  resetCommunitiesMockStore,
  type CommunitiesAdapter,
  type Community,
} from '@/features/communities';
import type { UserSummary } from '@/types/common';

const TEST_COMMUNITIES: Community[] = [
  {
    id: 'comm-kathmandu-valley',
    slug: 'kathmandu-valley-updates',
    name: 'Kathmandu Valley Updates',
    description: 'Transit updates and civic notices across Kathmandu, Lalitpur, and Bhaktapur.',
    category: 'local',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Kathmandu, Lalitpur & Bhaktapur',
    province: 'Bagmati Province',
    memberCount: 12900,
    postsPerDay: 54,
    accessType: 'public',
    membershipStatus: 'joined',
    admins: [
      { id: 'admin-1', name: 'Suman Maharjan', role: 'Valley Moderator' },
      { id: 'admin-2', name: 'Pratima Tuladhar', role: 'Transit Coordinator' },
    ],
  },
  {
    id: 'comm-nepal-roads',
    slug: 'nepal-road-infrastructure',
    name: 'Nepal Road & Infrastructure',
    description: 'Highway advisories, bridge notices, and roadworks tracking across provinces.',
    category: 'civic',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Nationwide Highways',
    province: 'Bagmati Province',
    memberCount: 18200,
    postsPerDay: 41,
    accessType: 'restricted',
    membershipStatus: 'not_joined',
  },
  {
    id: 'comm-pokhara-lakes',
    slug: 'pokhara-phewa-conservation',
    name: 'Pokhara & Phewa Conservation',
    description: 'Cleanups and environmental initiatives in Kaski.',
    category: 'environment',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Pokhara, Kaski',
    province: 'Gandaki Province',
    memberCount: 5600,
    postsPerDay: 23,
    accessType: 'public',
    membershipStatus: 'not_joined',
    admins: [{ id: 'admin-5', name: 'Anjali Gurung', role: 'Watershed Lead' }],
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
  {
    id: 'comm-karnali',
    slug: 'karnali-trail-climate-watch',
    name: 'Karnali Trail & Climate Watch',
    description: 'Sparse community for trail monitoring in Karnali.',
    category: 'environment',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Jumla & Humla',
    province: 'Karnali Province',
    memberCount: 410,
    postsPerDay: 1,
    accessType: 'public',
    membershipStatus: 'not_joined',
  },
];

const TEST_EXTRAS: Record<string, any> = {
  'kathmandu-valley-updates': {
    posts: [
      {
        id: 'ktm-post-1',
        author: {
          id: 'user-suman',
          name: 'Suman Maharjan',
          profileTo: `${ROUTES.profile}/user-suman`,
        },
        community: {
          id: 'comm-kathmandu-valley',
          name: 'Kathmandu Valley Updates',
          to: `${ROUTES.communities}/kathmandu-valley-updates`,
        },
        createdAtLabel: '42m ago',
        locationLabel: 'Patan Dhoka, Lalitpur',
        visibility: 'community',
        content:
          'Morning electric shuttle frequency on the Lagankhel–Ratnapark corridor improved to 12-minute intervals today.',
        likeCount: 64,
        commentCount: 2,
        shareCount: 9,
        isLiked: false,
        isSaved: false,
        comments: [
          {
            id: 'ktm-c1',
            authorName: 'Pratima Tuladhar',
            createdAtLabel: '28m ago',
            text: 'Thanks for confirming!',
          },
        ],
      },
    ],
    announcements: [
      {
        id: 'ann-ktm-2',
        title: 'Weekly Ward Waste Segregation Reminder',
        body: 'Ward collection will follow the standard segregation schedule.',
        postedAtLabel: '1d ago',
        authorName: 'Suman Maharjan',
        authorRole: 'Valley Moderator',
        isPinned: false,
      },
    ],
    members: [
      {
        id: 'm-ktm-1',
        name: 'Suman Maharjan',
        role: 'admin',
        roleLabel: 'Admin',
        locationLabel: 'Kathmandu',
        joinedAtLabel: '2024',
      },
      {
        id: 'm-ktm-2',
        name: 'Pratima Tuladhar',
        role: 'moderator',
        roleLabel: 'Moderator',
        locationLabel: 'Lalitpur',
        joinedAtLabel: '2024',
      },
      {
        id: 'm-ktm-3',
        name: 'Test Member',
        role: 'member',
        roleLabel: 'Member',
        locationLabel: 'Bhaktapur',
        joinedAtLabel: '2025',
      },
    ],
    events: [
      {
        id: 'ev-ktm-1',
        day: '18',
        month: 'Dec',
        title: 'Kathmandu Civic Tech & Transit Open Forum',
        dateTimeLabel: 'Dec 18 · 10:00 AM',
        locationLabel: 'City Hall',
        attendeesCount: 42,
      },
    ],
    rules: ['Be respectful and factual.'],
  },
  'pokhara-phewa-conservation': {
    posts: [
      {
        id: 'pkr-post-1',
        author: {
          id: 'user-anjali',
          name: 'Anjali Gurung',
          profileTo: `${ROUTES.profile}/user-anjali`,
        },
        community: {
          id: 'comm-pokhara-lakes',
          name: 'Pokhara & Phewa Conservation',
          to: `${ROUTES.communities}/pokhara-phewa-conservation`,
        },
        createdAtLabel: '4h ago',
        locationLabel: 'Lakeside, Pokhara',
        visibility: 'public',
        content:
          'Volunteers removed 320 kg of invasive water hyacinth along the northern Phewa inlet this morning.',
        likeCount: 93,
        commentCount: 1,
        shareCount: 19,
        isLiked: false,
        isSaved: false,
        comments: [],
      },
    ],
    announcements: [],
    members: [],
    events: [],
    rules: ['Be respectful and factual.'],
  },
};

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderCommunityDetail(
  initialEntry: string,
  adapter: CommunitiesAdapter = communitiesMockAdapter,
) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <CommunitiesProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedCommunityDetailRightSidebar />}
          >
            <Routes>
              <Route
                path={ROUTES.communityDetail}
                element={<CommunityDetailPage currentUser={TEST_USER} />}
              />
              <Route path={ROUTES.communities} element={<div>Discovery Route</div>} />
              <Route path={ROUTES.events} element={<div>Events Route</div>} />
            </Routes>
          </AppLayout>
        </CommunitiesProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Generic Community Detail Feature (Phase 2)', () => {
  beforeEach(() => {
    resetCommunitiesMockStore(TEST_COMMUNITIES, TEST_EXTRAS);
  });

  it('renders data-driven community detail for multiple distinct slugs', async () => {
    const { unmount } = renderCommunityDetail('/communities/kathmandu-valley-updates');

    expect(screen.getByLabelText('Loading community')).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', { name: 'Kathmandu Valley Updates' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bagmati Province · Kathmandu, Lalitpur & Bhaktapur/i)).toBeInTheDocument();
    expect(screen.getByText(/Morning electric shuttle frequency/i)).toBeInTheDocument();
    expect(screen.getByLabelText('About this community')).toBeInTheDocument();
    expect(screen.getByLabelText('Admins and moderators')).toBeInTheDocument();
    expect(screen.getByLabelText('Community rules')).toBeInTheDocument();

    unmount();

    renderCommunityDetail('/communities/pokhara-phewa-conservation');
    expect(
      await screen.findByRole('heading', { name: 'Pokhara & Phewa Conservation' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Gandaki Province · Pokhara, Kaski/i)).toBeInTheDocument();
    expect(screen.getByText(/invasive water hyacinth/i)).toBeInTheDocument();
    expect(screen.queryByText(/Morning electric shuttle frequency/i)).not.toBeInTheDocument();
  });

  it('handles invalid slugs gracefully with a not-found state and discovery link', async () => {
    renderCommunityDetail('/communities/does-not-exist-999');

    expect(
      await screen.findByRole('heading', { name: 'Community not found' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/does-not-exist-999/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to communities/i })).toHaveAttribute(
      'href',
      ROUTES.communities,
    );
  });

  it('supports join, leave, and request-to-join membership actions', async () => {
    const { unmount } = renderCommunityDetail('/communities/pokhara-phewa-conservation');
    await screen.findByRole('heading', { name: 'Pokhara & Phewa Conservation' });

    fireEvent.click(
      screen.getByRole('button', { name: 'Join Community Pokhara & Phewa Conservation' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Leave Pokhara & Phewa Conservation' }),
      ).toHaveTextContent('Joined');
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Leave Pokhara & Phewa Conservation' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Join Community Pokhara & Phewa Conservation' }),
      ).toHaveTextContent('Join Community');
    });

    unmount();

    renderCommunityDetail('/communities/nepal-road-infrastructure');
    await screen.findByRole('heading', { name: 'Nepal Road & Infrastructure' });

    fireEvent.click(
      screen.getByRole('button', { name: 'Request to Join Nepal Road & Infrastructure' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Cancel join request for Nepal Road & Infrastructure',
        }),
      ).toHaveTextContent('Request Pending');
    });
  });

  it('switches between Feed, Announcements, Members, and Events tabs and supports post interactions', async () => {
    renderCommunityDetail('/communities/kathmandu-valley-updates');
    await screen.findByRole('heading', { name: 'Kathmandu Valley Updates' });

    // Post interaction: like & comment
    const likeButtons = screen.getAllByRole('button', { name: /like ·/i });
    expect(likeButtons[0]).toHaveTextContent('Like · 64');
    fireEvent.click(likeButtons[0]);
    expect(likeButtons[0]).toHaveTextContent('Like · 65');

    // Submit a comment
    const commentInputs = screen.getAllByPlaceholderText('Write a comment...');
    fireEvent.change(commentInputs[0], { target: { value: 'Route 4 looks great today.' } });
    fireEvent.submit(commentInputs[0].closest('form')!);
    expect(screen.getByText('Route 4 looks great today.')).toBeInTheDocument();

    // Announcements tab
    fireEvent.click(screen.getByRole('tab', { name: /announcements/i }));
    expect(
      screen.getByText('Weekly Ward Waste Segregation Reminder'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Posted by Suman Maharjan/i)).toBeInTheDocument();

    // Members tab
    fireEvent.click(screen.getByRole('tab', { name: /members/i }));
    expect(screen.getByRole('heading', { name: 'Members & Stewards' })).toBeInTheDocument();
    expect(screen.getAllByText('Admin')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Moderator')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Member').length).toBeGreaterThan(0);

    // Events tab
    fireEvent.click(screen.getByRole('tab', { name: /events/i }));
    expect(
      screen.getByText('Kathmandu Civic Tech & Transit Open Forum'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse all events/i })).toHaveAttribute(
      'href',
      ROUTES.events,
    );
  });

  it('renders honest empty states across tabs for sparse communities', async () => {
    renderCommunityDetail('/communities/karnali-trail-climate-watch');
    await screen.findByRole('heading', { name: 'Karnali Trail & Climate Watch' });

    expect(screen.getByText('No posts in this community yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /announcements/i }));
    expect(screen.getByText('No announcements yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /events/i }));
    expect(screen.getByText('No upcoming community events')).toBeInTheDocument();
  });

  it('shows error state and recovers on retry', async () => {
    const fetchCommunityBySlug = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to reach server'))
      .mockImplementationOnce((slug: string) => communitiesMockAdapter.fetchCommunityBySlug(slug));

    const flakyAdapter: CommunitiesAdapter = {
      ...communitiesMockAdapter,
      fetchCommunityBySlug,
    };

    renderCommunityDetail('/communities/dhulikhel-community', flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to reach server');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Dhulikhel Community' }),
    ).toBeInTheDocument();
  });
});
