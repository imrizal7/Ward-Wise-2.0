import {
  communitiesMockAdapter,
  type Community,
  type MembershipStatus,
} from '@/features/communities';
import type {
  ExploreAdapter,
  ExplorePayload,
  ExplorePerson,
  ExplorePost,
  TrendingDiscussion,
} from '../types';

const INITIAL_TRENDING: TrendingDiscussion[] = [];

const INITIAL_POSTS: ExplorePost[] = [];

const INITIAL_PEOPLE: ExplorePerson[] = [];

let trendingStore: TrendingDiscussion[] = INITIAL_TRENDING.map((item) => ({ ...item }));
let postsStore: ExplorePost[] = INITIAL_POSTS.map((post) => ({ ...post }));
let peopleStore: ExplorePerson[] = INITIAL_PEOPLE.map((person) => ({ ...person }));

export function resetExploreMockStore(
  initialTrending: TrendingDiscussion[] = INITIAL_TRENDING,
  initialPosts: ExplorePost[] = INITIAL_POSTS,
  initialPeople: ExplorePerson[] = INITIAL_PEOPLE,
): void {
  trendingStore = initialTrending.map((item) => ({ ...item }));
  postsStore = initialPosts.map((post) => ({ ...post }));
  peopleStore = initialPeople.map((person) => ({ ...person }));
}

export const exploreMockAdapter: ExploreAdapter = {
  isMock: true,

  async fetchExplore(): Promise<ExplorePayload> {
    const communities = await communitiesMockAdapter.fetchCommunities();
    return {
      trending: trendingStore.map((item) => ({ ...item })),
      posts: postsStore.map((post) => ({
        ...post,
        comments: post.comments.map((comment) => ({ ...comment })),
      })),
      communities,
      people: peopleStore.map((person) => ({ ...person })),
    };
  },

  async toggleCommunityMembership(community: Community): Promise<Community> {
    const nextStatus: MembershipStatus =
      community.membershipStatus === 'joined' || community.membershipStatus === 'request_pending'
        ? 'not_joined'
        : community.accessType === 'public'
          ? 'joined'
          : 'request_pending';

    return communitiesMockAdapter.updateMembership(community.id, nextStatus);
  },
};
