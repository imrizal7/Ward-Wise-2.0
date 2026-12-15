import type { PostData } from '@/types/common';

export type FeedTab = 'for-you' | 'following' | 'government-notices';

export interface FeedComment {
  id: string;
  authorName: string;
  authorAvatarUrl?: string;
  createdAtLabel: string;
  text: string;
}

export interface FeedPost extends PostData {
  scope: 'national' | 'community';
  isFollowingAuthor: boolean;
  comments: FeedComment[];
  geminiSummary?: string;
}

export interface CreatePostInput {
  content: string;
  locationLabel?: string;
  mediaUrl?: string;
  mediaAlt?: string;
  activityTag?: string;
  isLiveDiscussion?: boolean;
}

export interface UpcomingEventItem {
  id: string;
  day: string;
  month: string;
  timeAndPlace: string;
  title: string;
  to: string;
}

export interface SuggestedCommunityItem {
  id: string;
  name: string;
  meta: string;
  avatarUrl?: string;
  isJoined: boolean;
  to: string;
}

export interface SuggestedPersonItem {
  id: string;
  name: string;
  meta: string;
  avatarUrl?: string;
  isFollowing: boolean;
}

export interface HomeFeedPayload {
  posts: FeedPost[];
  upcomingEvents: UpcomingEventItem[];
  suggestedCommunities: SuggestedCommunityItem[];
  suggestedPeople: SuggestedPersonItem[];
}

export interface HomeFeedAdapter {
  readonly isMock: boolean;
  fetchFeed: () => Promise<HomeFeedPayload>;
  createPost: (input: CreatePostInput, authorName: string, authorAvatarUrl?: string) => FeedPost;
}
