import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { ROUTES } from '@/app/routes';
import { AppLayout } from '@/components/layout';
import { resetCommunitiesMockStore } from '@/features/communities';
import {
  ConnectedExploreRightSidebar,
  ExplorePage,
  ExploreProvider,
  exploreMockAdapter,
  type ExploreAdapter,
} from '@/features/explore';
import type { UserSummary } from '@/types/common';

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
    resetCommunitiesMockStore();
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
