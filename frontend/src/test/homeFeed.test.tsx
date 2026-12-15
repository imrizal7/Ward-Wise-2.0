import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { AppLayout } from '@/components/layout';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import {
  ConnectedHomeFeedRightSidebar,
  HomeFeedPage,
  HomeFeedProvider,
  homeFeedMockAdapter,
  type HomeFeedAdapter,
} from '@/features/home-feed';
import type { UserSummary } from '@/types/common';

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderHomeFeed(adapter: HomeFeedAdapter = homeFeedMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <HomeFeedProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedHomeFeedRightSidebar />}
          >
            <HomeFeedPage currentUser={TEST_USER} />
          </AppLayout>
        </HomeFeedProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Home Feed Feature (Phase 2)', () => {
  it('loads national feed by default without Marketplace, Stories, or messaging', async () => {
    renderHomeFeed();

    expect(screen.getByLabelText('Loading feed')).toBeInTheDocument();

    expect(await screen.findByText('Ramesh Adhikari')).toBeInTheDocument();
    expect(screen.getByText('Anjali Tamang')).toBeInTheDocument();
    expect(screen.getByText('Nirmala Poudel')).toBeInTheDocument();

    expect(screen.queryByText('Store')).not.toBeInTheDocument();
    expect(screen.queryByText('Marketplace')).not.toBeInTheDocument();
    expect(screen.queryByText('Stories')).not.toBeInTheDocument();
  });

  it('switches between For You and Following tabs and filters by search query', async () => {
    renderHomeFeed();
    await screen.findByText('Nirmala Poudel');

    fireEvent.click(screen.getByRole('tab', { name: 'Following' }));
    expect(screen.getByText('Ramesh Adhikari')).toBeInTheDocument();
    expect(screen.queryByText('Nirmala Poudel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'For You' }));
    expect(screen.getByText('Nirmala Poudel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Search feed' }));
    const searchInput = screen.getByPlaceholderText(/filter posts by keyword/i);
    fireEvent.change(searchInput, { target: { value: 'nonexistent-query-xyz' } });

    expect(screen.getByText('No matching posts found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show national feed' }));
    expect(screen.getByText('Nirmala Poudel')).toBeInTheDocument();
  });

  it('shows error state and recovers on retry', async () => {
    const fetchFeed = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockImplementationOnce(() => homeFeedMockAdapter.fetchFeed());

    const flakyAdapter: HomeFeedAdapter = {
      isMock: true,
      fetchFeed,
      createPost: homeFeedMockAdapter.createPost,
    };

    renderHomeFeed(flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Network offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText('Ramesh Adhikari')).toBeInTheDocument();
    });
  });

  it('creates a new post via PostComposer without mandatory location', async () => {
    renderHomeFeed();
    await screen.findByText('Ramesh Adhikari');

    const composerInput = screen.getByPlaceholderText(/what's happening in your community, sita/i);
    fireEvent.change(composerInput, {
      target: { value: 'Community blood donation camp this Saturday.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));

    expect(
      screen.getByText('Community blood donation camp this Saturday.'),
    ).toBeInTheDocument();
  });

  it('supports like, save, comment drawer/submission, Gemini preview, and right sidebar actions', async () => {
    renderHomeFeed();
    await screen.findByText('Ramesh Adhikari');

    // Like first post (184 -> 185)
    fireEvent.click(screen.getByRole('button', { name: /like · 184/i }));
    expect(screen.getByRole('button', { name: /like · 185/i })).toBeInTheDocument();

    // Save first post
    const saveButtons = screen.getAllByRole('button', { name: /^save$/i });
    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole('button', { name: /^saved$/i })).toBeInTheDocument();

    // Open comments & add a comment
    fireEvent.click(screen.getByRole('button', { name: /comment · 2/i }));
    expect(
      screen.getByText('Thanks for the heads-up, taking the Banepa bypass this morning.'),
    ).toBeInTheDocument();

    const commentInputs = screen.getAllByLabelText('Write a comment');
    fireEvent.change(commentInputs[0], { target: { value: 'Clear update, thank you!' } });
    fireEvent.submit(commentInputs[0].closest('form')!);
    expect(screen.getByText('Clear update, thank you!')).toBeInTheDocument();

    // Gemini preview toggle
    const geminiButtons = screen.getAllByRole('button', { name: 'Gemini' });
    fireEvent.click(geminiButtons[0]);
    expect(screen.getByText('Gemini Context Preview')).toBeInTheDocument();

    // Right sidebar Join community & Follow/Dismiss person
    const joinButtons = screen.getAllByRole('button', { name: 'Join' });
    fireEvent.click(joinButtons[0]);
    expect(screen.getByRole('button', { name: 'Joined' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    expect(screen.getByRole('button', { name: 'Following' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Bikram Thapa')).not.toBeInTheDocument();
  });

  it('supports dark theme toggle on the Home Feed page', async () => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();

    renderHomeFeed();
    await screen.findByText('Ramesh Adhikari');

    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('switches to Government Notices tab, displays notice details with document link, and shows clean empty state on filter', async () => {
    renderHomeFeed();
    await screen.findByText('Ramesh Adhikari');

    // Switch to Government Notices tab
    const noticeTab = screen.getByRole('tab', { name: /government notices/i });
    expect(noticeTab).toBeInTheDocument();
    fireEvent.click(noticeTab);

    // Verify Government Notice details are visible
    expect(screen.getByText('Ward 4 Municipal Office')).toBeInTheDocument();
    expect(
      screen.getByText('Official Notice: Property Tax Assessment & Citizen Rebate Guidelines 2081'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Timely tax clearance discounts of 10% are applicable/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ward 4, Dhulikhel/i)).toBeInTheDocument();

    // Verify Document link
    const docLink = screen.getByRole('link', { name: /view original document/i });
    expect(docLink).toBeInTheDocument();
    expect(docLink).toHaveAttribute('href', expect.stringContaining('unsplash.com'));

    // Ordinary posts like Ramesh Adhikari or Nirmala Poudel should be filtered out
    expect(screen.queryByText('Ramesh Adhikari')).not.toBeInTheDocument();
    expect(screen.queryByText('Nirmala Poudel')).not.toBeInTheDocument();

    // Search inside Government Notices for non-existent text -> clean empty state
    fireEvent.click(screen.getByRole('button', { name: 'Search feed' }));
    const searchInput = screen.getByPlaceholderText(/filter posts by keyword/i);
    fireEvent.change(searchInput, { target: { value: 'nonexistent-notice-xyz' } });

    expect(screen.getByText('No matching posts found')).toBeInTheDocument();

    // Switch back to For You
    fireEvent.click(screen.getByRole('tab', { name: 'For You' }));
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(await screen.findByText('Ramesh Adhikari')).toBeInTheDocument();
  });
});
