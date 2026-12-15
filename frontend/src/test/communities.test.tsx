import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { AppLayout } from '@/components/layout';
import {
  CommunitiesPage,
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
  },
  {
    id: 'comm-koshi-tech',
    slug: 'eastern-nepal-civic-tech',
    name: 'Eastern Nepal Civic Tech',
    description: 'Open data and municipal tech in Eastern Nepal.',
    category: 'technology',
    coverImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    locationLabel: 'Biratnagar & Dharan',
    province: 'Koshi Province',
    memberCount: 3100,
    postsPerDay: 19,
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

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderCommunitiesPage(adapter: CommunitiesAdapter = communitiesMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <AppLayout topNavItems={TOP_NAV_ITEMS} currentUser={TEST_USER}>
          <CommunitiesPage adapter={adapter} />
        </AppLayout>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Community Discovery Feature (Phase 1)', () => {
  beforeEach(() => {
    resetCommunitiesMockStore(TEST_COMMUNITIES);
  });

  it('renders clean empty state when no communities exist in database', async () => {
    resetCommunitiesMockStore([]);
    renderCommunitiesPage();
    expect(screen.getByLabelText('Loading communities')).toBeInTheDocument();
    expect(await screen.findByText('No communities available yet')).toBeInTheDocument();
  });

  it('renders loading state and then nationwide communities across provinces', async () => {
    renderCommunitiesPage();

    expect(screen.getByLabelText('Loading communities')).toBeInTheDocument();

    expect(await screen.findByText('Kathmandu Valley Updates')).toBeInTheDocument();
    expect(screen.getByText('Nepal Road & Infrastructure')).toBeInTheDocument();
    expect(screen.getByText('Pokhara & Phewa Conservation')).toBeInTheDocument();
    expect(screen.getByText('Eastern Nepal Civic Tech')).toBeInTheDocument();
  });

  it('filters communities by search query, category, and province, and clears filters', async () => {
    renderCommunitiesPage();
    await screen.findByText('Kathmandu Valley Updates');

    // Search
    const searchInput = screen.getByPlaceholderText(/search communities, districts, or topics/i);
    fireEvent.change(searchInput, { target: { value: 'Pokhara' } });

    expect(screen.getByText('Pokhara & Phewa Conservation')).toBeInTheDocument();
    expect(screen.queryByText('Kathmandu Valley Updates')).not.toBeInTheDocument();

    // Clear filters
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Kathmandu Valley Updates')).toBeInTheDocument();

    // Category filter
    fireEvent.click(screen.getByRole('button', { name: 'Technology' }));
    expect(screen.getByText('Eastern Nepal Civic Tech')).toBeInTheDocument();
    expect(screen.queryByText('Pokhara & Phewa Conservation')).not.toBeInTheDocument();

    // Province filter (no match with Technology + Gandaki Province -> no-results state)
    fireEvent.change(screen.getByLabelText('Filter by province'), {
      target: { value: 'Gandaki Province' },
    });
    expect(screen.getByText('No matching communities found')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(screen.getByText('Pokhara & Phewa Conservation')).toBeInTheDocument();

    // Province filter alone
    fireEvent.change(screen.getByLabelText('Filter by province'), {
      target: { value: 'Koshi Province' },
    });
    expect(screen.getByText('Eastern Nepal Civic Tech')).toBeInTheDocument();
    expect(screen.queryByText('Dhulikhel Community')).not.toBeInTheDocument();
  });

  it('supports join and leave actions for public communities', async () => {
    renderCommunitiesPage();
    await screen.findByText('Pokhara & Phewa Conservation');

    const joinBtn = screen.getByRole('button', {
      name: 'Join Community Pokhara & Phewa Conservation',
    });
    fireEvent.click(joinBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Leave Pokhara & Phewa Conservation' }),
      ).toHaveTextContent('Joined');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Leave Pokhara & Phewa Conservation' }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Join Community Pokhara & Phewa Conservation' }),
      ).toHaveTextContent('Join Community');
    });
  });

  it('supports request-to-join and cancel request for restricted and private communities', async () => {
    renderCommunitiesPage();
    await screen.findByText('Nepal Road & Infrastructure');

    const requestBtn = screen.getByRole('button', {
      name: 'Request to Join Nepal Road & Infrastructure',
    });
    fireEvent.click(requestBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Cancel join request for Nepal Road & Infrastructure',
        }),
      ).toHaveTextContent('Request Pending');
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Cancel join request for Nepal Road & Infrastructure',
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Request to Join Nepal Road & Infrastructure',
        }),
      ).toHaveTextContent('Request to Join');
    });
  });

  it('validates and creates a new mock community via the Create Community modal', async () => {
    renderCommunitiesPage();
    await screen.findByText('Kathmandu Valley Updates');

    fireEvent.click(screen.getByRole('button', { name: /create community/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Submit empty form -> validation errors
    const submitButtons = screen.getAllByRole('button', { name: 'Create Community' });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    expect(
      screen.getByText('Community name must be at least 3 characters.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Description must be at least 10 characters.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Please enter a municipality, district, or region.'),
    ).toBeInTheDocument();

    // Fill valid fields
    fireEvent.change(screen.getByLabelText('Community Name'), {
      target: { value: 'Butwal Green Ward Network' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Neighborhood waste reduction and urban tree-planting across Butwal.' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'environment' },
    });
    fireEvent.change(screen.getByLabelText('Province'), {
      target: { value: 'Lumbini Province' },
    });
    fireEvent.change(screen.getByLabelText('Municipality / Location'), {
      target: { value: 'Butwal, Rupandehi' },
    });

    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Butwal Green Ward Network')).toBeInTheDocument();
    const detailLinks = screen.getAllByRole('link', { name: 'Butwal Green Ward Network' });
    expect(detailLinks[0]).toHaveAttribute('href', '/communities/butwal-green-ward-network');
  });

  it('renders empty state when dataset is empty and error state with retry on failure', async () => {
    const emptyAdapter: CommunitiesAdapter = {
      ...communitiesMockAdapter,
      fetchCommunities: vi.fn().mockResolvedValue([]),
    };

    const { unmount } = renderCommunitiesPage(emptyAdapter);
    expect(await screen.findByText('No communities available yet')).toBeInTheDocument();
    unmount();

    const fetchCommunities = vi
      .fn()
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockImplementationOnce(() => communitiesMockAdapter.fetchCommunities());

    const flakyAdapter: CommunitiesAdapter = {
      ...communitiesMockAdapter,
      fetchCommunities,
    };

    renderCommunitiesPage(flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Kathmandu Valley Updates')).toBeInTheDocument();
  });

  it('links community cards to /communities/:slug', async () => {
    renderCommunitiesPage();
    const links = await screen.findAllByRole('link', { name: 'Dhulikhel Community' });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link).toHaveAttribute('href', '/communities/dhulikhel-community');
    });
  });
});
