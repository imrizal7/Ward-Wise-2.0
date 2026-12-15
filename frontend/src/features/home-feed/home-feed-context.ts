import { createContext } from 'react';
import type {
  CreatePostInput,
  FeedPost,
  FeedTab,
  SuggestedCommunityItem,
  SuggestedPersonItem,
  UpcomingEventItem,
} from './types';

export interface HomeFeedContextValue {
  posts: FeedPost[];
  upcomingEvents: UpcomingEventItem[];
  suggestedCommunities: SuggestedCommunityItem[];
  suggestedPeople: SuggestedPersonItem[];
  isLoading: boolean;
  error: string | null;
  activeTab: FeedTab;
  searchQuery: string;
  setActiveTab: (tab: FeedTab) => void;
  setSearchQuery: (query: string) => void;
  reload: () => Promise<void>;
  createPost: (input: CreatePostInput, authorName: string, authorAvatarUrl?: string) => void;
  deletePost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => void;
  toggleSave: (postId: string) => void;
  incrementShare: (postId: string) => void;
  addComment: (postId: string, authorName: string, text: string, authorAvatarUrl?: string) => void;
  toggleJoinCommunity: (communityId: string) => void;
  toggleFollowPerson: (personId: string) => void;
  dismissPerson: (personId: string) => void;
}

export const HomeFeedContext = createContext<HomeFeedContextValue | undefined>(undefined);
