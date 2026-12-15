import type {
  CreatePostInput,
  FeedPost,
  HomeFeedAdapter,
  HomeFeedPayload,
  SuggestedCommunityItem,
  SuggestedPersonItem,
  UpcomingEventItem,
} from '../types';

/**
 * Isolated mock adapter for the Home Feed until Person 4's backend API is connected.
 * All mutations live strictly in client React state for the current session and do NOT persist.
 */
const INITIAL_POSTS: FeedPost[] = [];

const UPCOMING_EVENTS: UpcomingEventItem[] = [];

const SUGGESTED_COMMUNITIES: SuggestedCommunityItem[] = [];

const SUGGESTED_PEOPLE: SuggestedPersonItem[] = [];

export const homeFeedMockAdapter: HomeFeedAdapter = {
  isMock: true,

  async fetchFeed(): Promise<HomeFeedPayload> {
    return {
      posts: INITIAL_POSTS.map((post) => ({
        ...post,
        comments: [...post.comments],
      })),
      upcomingEvents: [...UPCOMING_EVENTS],
      suggestedCommunities: SUGGESTED_COMMUNITIES.map((c) => ({ ...c })),
      suggestedPeople: SUGGESTED_PEOPLE.map((p) => ({ ...p })),
    };
  },

  createPost(
    input: CreatePostInput,
    authorName: string,
    authorAvatarUrl?: string,
  ): FeedPost {
    const prefixParts: string[] = [];
    if (input.isLiveDiscussion) prefixParts.push('[Live Discussion]');
    if (input.activityTag?.trim()) prefixParts.push(`[${input.activityTag.trim()}]`);

    const formattedContent =
      prefixParts.length > 0 ? `${prefixParts.join(' ')} ${input.content.trim()}` : input.content.trim();

    return {
      id: `session-post-${Date.now()}`,
      scope: 'national',
      isFollowingAuthor: true,
      author: {
        id: 'current-user',
        name: authorName,
        avatarUrl: authorAvatarUrl,
        profileTo: '/profile',
      },
      createdAtLabel: 'Just now',
      locationLabel: input.locationLabel?.trim() || undefined,
      visibility: 'public',
      content: formattedContent,
      media: input.mediaUrl?.trim()
        ? {
            type: 'image',
            url: input.mediaUrl.trim(),
            alt: input.mediaAlt?.trim() || 'Community post attachment',
            variant: 'full',
          }
        : undefined,
      likeCount: 0,
      commentCount: 0,
      shareCount: 0,
      isLiked: false,
      isSaved: false,
      comments: [],
    };
  },
};
