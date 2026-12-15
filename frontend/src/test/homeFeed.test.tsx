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
  type CreatePostInput,
  type FeedPost,
  type HomeFeedAdapter,
  type SuggestedCommunityItem,
  type SuggestedPersonItem,
} from '@/features/home-feed';
import type { UserSummary } from '@/types/common';

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

const TEST_FEED_POSTS: FeedPost[] = [
  {
    id: 'test-post-1',
    scope: 'national',
    isFollowingAuthor: true,
    author: {
      id: 'test-user-1',
      name: 'Test Author A',
      profileTo: '/profile',
    },
    community: {
      id: 'test-comm-1',
      name: 'Civic Forum',
      to: '/communities',
    },
    createdAtLabel: '1h',
    locationLabel: 'Ward 4',
    visibility: 'public',
    content: 'Morning traffic and roadworks update for commuters.',
    likeCount: 184,
    commentCount: 2,
    shareCount: 14,
    isLiked: false,
    isSaved: false,
    geminiSummary: 'Roadworks underway.',
    comments: [
      {
        id: 'tc-1',
        authorName: 'Test Author B',
        createdAtLabel: '30m ago',
        text: 'Thanks for the heads-up, taking the Banepa bypass this morning.',
      },
    ],
  },
  {
    id: 'test-post-2',
    scope: 'national',
    isFollowingAuthor: false,
    author: {
      id: 'test-user-2',
      name: 'Test Author B',
      profileTo: '/profile',
    },
    createdAtLabel: '2h',
    visibility: 'public',
    content: 'Clean energy bus update.',
    likeCount: 10,
    commentCount: 0,
    shareCount: 1,
    isLiked: false,
    isSaved: false,
    comments: [],
  },
];

const TEST_SIDEBAR_COMMUNITIES: SuggestedCommunityItem[] = [
  {
    id: 'comm-1',
    name: 'Test Community',
    meta: 'Civic · 1.2k members',
    to: '/communities',
    isJoined: false,
  },
];

const TEST_SIDEBAR_PEOPLE: SuggestedPersonItem[] = [
  {
    id: 'person-1',
    name: 'Bikram Thapa',
    meta: 'Civic contributor',
    isFollowing: false,
  },
];

function createTestFeedAdapter(posts: FeedPost[] = TEST_FEED_POSTS): HomeFeedAdapter {
  let postList = [...posts];
  return {
    isMock: true,
    async fetchFeed() {
      return {
        posts: postList.map((p) => ({ ...p, comments: [...p.comments] })),
        upcomingEvents: [],
        suggestedCommunities: TEST_SIDEBAR_COMMUNITIES.map((c) => ({ ...c })),
        suggestedPeople: TEST_SIDEBAR_PEOPLE.map((p) => ({ ...p })),
      };
    },
    createPost(input: CreatePostInput, authorName: string, authorAvatarUrl?: string): FeedPost {
      const created: FeedPost = {
        id: `post-${Date.now()}`,
        scope: 'national',
        isFollowingAuthor: true,
        author: {
          id: 'me',
          name: authorName,
          avatarUrl: authorAvatarUrl,
          profileTo: '/profile',
        },
        createdAtLabel: 'Just now',
        visibility: 'public',
        content: input.content,
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        isLiked: false,
        isSaved: false,
        comments: [],
      };
      postList = [created, ...postList];
      return created;
    },
  };
}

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
  it('renders clean empty state by default without Marketplace, Stories, or messaging', async () => {
    renderHomeFeed();

    expect(screen.getByLabelText('Loading feed')).toBeInTheDocument();
    expect(await screen.findByText('No community posts yet')).toBeInTheDocument();
    expect(screen.getByText('Be the first to share an update!')).toBeInTheDocument();
    expect(screen.getByText('No upcoming events scheduled.')).toBeInTheDocument();
    expect(screen.getByText('No suggested communities yet.')).toBeInTheDocument();

    expect(screen.queryByText('Store')).not.toBeInTheDocument();
    expect(screen.queryByText('Marketplace')).not.toBeInTheDocument();
    expect(screen.queryByText('Stories')).not.toBeInTheDocument();
  });

  it('switches between For You and Following tabs and filters by search query with test adapter', async () => {
    renderHomeFeed(createTestFeedAdapter());
    await screen.findByText('Test Author A');

    fireEvent.click(screen.getByRole('tab', { name: 'Following' }));
    expect(screen.getByText('Test Author A')).toBeInTheDocument();
    expect(screen.queryByText('Test Author B')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Search feed' }));
    const searchInput = screen.getByPlaceholderText(/filter posts by keyword/i);
    fireEvent.change(searchInput, { target: { value: 'nonexistent-query-xyz' } });

    expect(screen.getByText('No matching posts found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show national feed' }));
    expect(screen.getByText('Test Author A')).toBeInTheDocument();
  });

  it('shows error state and recovers on retry', async () => {
    const testAdapter = createTestFeedAdapter();
    const fetchFeed = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockImplementationOnce(() => testAdapter.fetchFeed());

    const flakyAdapter: HomeFeedAdapter = {
      isMock: true,
      fetchFeed,
      createPost: testAdapter.createPost,
    };

    renderHomeFeed(flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Network offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText('Test Author A')).toBeInTheDocument();
    });
  });

  it('creates a new post via PostComposer without mandatory location', async () => {
    renderHomeFeed(createTestFeedAdapter());
    await screen.findByText('Test Author A');

    const composerInput = screen.getByLabelText('Create post content');
    fireEvent.change(composerInput, {
      target: { value: 'Community blood donation camp this Saturday.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));

    expect(
      screen.getByText('Community blood donation camp this Saturday.'),
    ).toBeInTheDocument();
  });

  it('supports like, save, comment drawer/submission, Gemini preview, and right sidebar actions', async () => {
    renderHomeFeed(createTestFeedAdapter());
    await screen.findByText('Test Author A');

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

    renderHomeFeed(createTestFeedAdapter());
    await screen.findByText('Test Author A');

    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
