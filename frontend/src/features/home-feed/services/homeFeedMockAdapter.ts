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
const INITIAL_POSTS: FeedPost[] = [
  {
    id: 'post-nepal-1',
    scope: 'national',
    isFollowingAuthor: true,
    author: {
      id: 'user-ramesh',
      name: 'Ramesh Adhikari',
      profileTo: '/profile',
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
      alt: 'Hillside highway road maintenance in Nepal',
      variant: 'compact-left',
      categoryLabel: 'Civic & Roads · Ward 4',
      headline: 'Araniko Highway asphalt patching & retaining wall repair near Dhulikhel turnoff.',
      summary:
        'Single-lane alternating traffic is active until 4:00 PM today. Expect 15-minute delays for buses and private vehicles.',
    },
    likeCount: 184,
    commentCount: 2,
    shareCount: 14,
    isLiked: false,
    isSaved: false,
    geminiSummary:
      'Summary: Single-lane traffic near Dhulikhel turnoff on Araniko Highway until 4:00 PM today due to asphalt patching (~15 min delay).',
    comments: [
      {
        id: 'c-1',
        authorName: 'Prakash Shrestha',
        createdAtLabel: '42m',
        text: 'Thanks for the heads-up, taking the Banepa bypass this morning.',
      },
      {
        id: 'c-2',
        authorName: 'Sita Gurung',
        createdAtLabel: '25m',
        text: 'Traffic volunteers are also stationed near the hospital junction.',
      },
    ],
  },
  {
    id: 'post-nepal-2',
    scope: 'national',
    isFollowingAuthor: true,
    author: {
      id: 'user-anjali',
      name: 'Anjali Tamang',
      profileTo: '/profile',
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
      'Morning electric bus service on the Lagankhel–Ratnapark route ran every 12 minutes today. Much quieter commute across the ring road with fewer delays.',
    media: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1000&q=80',
      alt: 'Green city transit bus on a tree-lined road',
      variant: 'full',
    },
    likeCount: 126,
    commentCount: 1,
    shareCount: 7,
    isLiked: false,
    isSaved: false,
    geminiSummary:
      'Summary: Lagankhel–Ratnapark electric bus frequency held steady at 12-minute headways with smoother ring road transit.',
    comments: [
      {
        id: 'c-3',
        authorName: 'Bikram Thapa',
        createdAtLabel: '2h',
        text: 'Evening trips around 5:30 PM have also been much more predictable this week.',
      },
    ],
  },
  {
    id: 'post-nepal-3',
    scope: 'national',
    isFollowingAuthor: false,
    author: {
      id: 'user-nirmala',
      name: 'Nirmala Poudel',
      profileTo: '/profile',
    },
    community: {
      id: 'comm-national-civic',
      name: 'Nepal Civic Forum',
      to: '/communities/nepal-civic',
    },
    createdAtLabel: '5h',
    visibility: 'public',
    content:
      'Public consultation draft on municipal waste sorting and community composting centers is open for citizen feedback through Friday. Share practical ideas from your ward.',
    likeCount: 92,
    commentCount: 0,
    shareCount: 19,
    isLiked: false,
    isSaved: false,
    geminiSummary:
      'Summary: National municipal waste-sorting consultation accepts citizen feedback until Friday.',
    comments: [],
  },
  {
    id: 'notice-gov-ward4-tax',
    scope: 'national',
    isFollowingAuthor: false,
    author: {
      id: 'gov-ward-4',
      name: 'Ward 4 Municipal Office',
      profileTo: '/profile',
    },
    community: {
      id: 'comm-dhulikhel-admin',
      name: 'Dhulikhel Municipality',
      to: '/communities/dhulikhel',
    },
    createdAtLabel: '6h',
    locationLabel: 'Ward 4, Dhulikhel',
    visibility: 'public',
    sourceType: 'government_notice',
    content:
      'All residents are hereby notified regarding property tax rebate deadlines and annual municipal assessment guidelines for fiscal year 2081/82.\n\nNotice Reference: W4-2081-TAX-01',
    media: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=900&q=80',
      alt: 'Scanned Government Notice Document',
      variant: 'compact-left',
      categoryLabel: 'Government Notice · Ward 4 Office',
      headline: 'Official Notice: Property Tax Assessment & Citizen Rebate Guidelines 2081',
      summary:
        'Timely tax clearance discounts of 10% are applicable until the end of Poush 2081 at the Ward 4 municipal counter.',
    },
    likeCount: 45,
    commentCount: 0,
    shareCount: 12,
    isLiked: false,
    isSaved: false,
    geminiSummary:
      'Summary: 10% tax rebate applicable until end of Poush 2081 at Ward 4 municipal revenue counter.',
    comments: [],
  },
];

const UPCOMING_EVENTS: UpcomingEventItem[] = [
  {
    id: 'event-1',
    day: '12',
    month: 'Dec',
    timeAndPlace: '7:30 AM · Dhulikhel Bazaar',
    title: 'Dhulikhel Community Meetup',
    to: '/events',
  },
  {
    id: 'event-2',
    day: '14',
    month: 'Dec',
    timeAndPlace: '10:00 AM · Pulchowk, Lalitpur',
    title: 'Kathmandu Civic Tech Talk',
    to: '/events',
  },
  {
    id: 'event-3',
    day: '16',
    month: 'Dec',
    timeAndPlace: '2:00 PM · 28 Kilo, Dhulikhel',
    title: 'KU Student Winter Showcase',
    to: '/events',
  },
];

const SUGGESTED_COMMUNITIES: SuggestedCommunityItem[] = [
  {
    id: 'sugg-comm-1',
    name: 'Kavre Organic Growers',
    meta: 'Banepa · 3.8k members',
    isJoined: false,
    to: '/communities',
  },
  {
    id: 'sugg-comm-2',
    name: 'Patan Heritage Walkers',
    meta: 'Lalitpur · 2.4k members',
    isJoined: false,
    to: '/communities',
  },
];

const SUGGESTED_PEOPLE: SuggestedPersonItem[] = [
  {
    id: 'sugg-person-1',
    name: 'Bikram Thapa',
    meta: '8 mutual · Banepa',
    isFollowing: false,
  },
];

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
