import { ROUTES } from '@/app/routes';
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

const INITIAL_TRENDING: TrendingDiscussion[] = [
  {
    id: 'trend-1',
    topicLabel: 'Roads · Bagmati',
    title: 'Dhulikhel Ward Road Maintenance & Widening Schedule',
    meta: '142 posts today · 48 Hello Sarkar links',
    category: 'civic-roads',
    province: 'Bagmati Province',
    targetTo: `${ROUTES.communities}/nepal-road-infrastructure`,
  },
  {
    id: 'trend-2',
    topicLabel: 'Transit · Lalitpur',
    title: 'Electric bus expansion on Ring Road routes',
    meta: '96 posts today · Kathmandu Valley Updates',
    category: 'civic-roads',
    province: 'Bagmati Province',
    targetTo: `${ROUTES.communities}/kathmandu-valley-updates`,
  },
  {
    id: 'trend-3',
    topicLabel: 'Agriculture · Gandaki',
    title: 'Winter vegetable & mustard seed cooperative prices',
    meta: '64 posts today · Pokhara & Kaski Growers',
    category: 'local-economy',
    province: 'Gandaki Province',
    targetTo: `${ROUTES.communities}/pokhara-phewa-conservation`,
  },
];

const INITIAL_POSTS: ExplorePost[] = [
  {
    id: 'explore-post-1',
    author: {
      id: 'user-prakash',
      name: 'Prakash Shrestha',
      profileTo: `${ROUTES.profile}/user-prakash`,
    },
    community: {
      id: 'comm-ku-students',
      name: 'KU Students Community',
      to: `${ROUTES.communities}/ku-students-community`,
    },
    createdAtLabel: '2h ago',
    locationLabel: '28 Kilo, Dhulikhel',
    visibility: 'public',
    category: 'education',
    province: 'Bagmati Province',
    content:
      'Our civil engineering department published open-access air quality sensor readings for Dhulikhel and Banepa for November–December. Full CSV logs are available for student researchers.',
    likeCount: 218,
    commentCount: 1,
    shareCount: 29,
    isLiked: false,
    isSaved: false,
    geminiSummary:
      'Open-access PM2.5 and PM10 readings from 4 campus sensors show morning inversion peaks between 6:30–8:30 AM.',
    comments: [
      {
        id: 'exp-c1',
        authorName: 'Anjali Tamang',
        createdAtLabel: '1h ago',
        text: 'Helpful dataset for our winter transit study!',
      },
    ],
  },
  {
    id: 'explore-post-2',
    author: {
      id: 'user-sunita',
      name: 'Sunita Lama',
      profileTo: `${ROUTES.profile}/user-sunita`,
    },
    community: {
      id: 'comm-kathmandu-valley',
      name: 'Kathmandu Valley Updates',
      to: `${ROUTES.communities}/kathmandu-valley-updates`,
    },
    createdAtLabel: '4h ago',
    locationLabel: 'Patan, Lalitpur',
    visibility: 'public',
    category: 'heritage-culture',
    province: 'Bagmati Province',
    content:
      'Volunteers restored traditional stone spouts (Hiti) drainage channels around Patan Ward 16 ahead of the winter festival calendar. Heritage walk map updated.',
    likeCount: 164,
    commentCount: 0,
    shareCount: 22,
    isLiked: true,
    isSaved: false,
    comments: [],
  },
  {
    id: 'explore-post-3',
    author: {
      id: 'user-nabin',
      name: 'Nabin Karki',
      profileTo: `${ROUTES.profile}/user-nabin`,
    },
    community: {
      id: 'comm-biratnagar-tech',
      name: 'Eastern Nepal Civic Tech',
      to: `${ROUTES.communities}/eastern-nepal-civic-tech`,
    },
    createdAtLabel: '6h ago',
    locationLabel: 'Biratnagar, Morang',
    visibility: 'public',
    category: 'local-economy',
    province: 'Koshi Province',
    content:
      'Local agro-cooperatives in Morang and Sunsari launched a shared cold-storage booking sheet to reduce post-harvest winter tomato losses.',
    likeCount: 112,
    commentCount: 0,
    shareCount: 18,
    isLiked: false,
    isSaved: false,
    comments: [],
  },
  {
    id: 'explore-post-4',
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
    createdAtLabel: '8h ago',
    locationLabel: 'Pokhara, Kaski',
    visibility: 'public',
    category: 'environment',
    province: 'Gandaki Province',
    content:
      'Phewa northern inlet cleanup wrapped with 45 volunteers and 320 kg of cleared invasive biomass. Next Saturday session starts at 6:45 AM.',
    likeCount: 189,
    commentCount: 0,
    shareCount: 31,
    isLiked: false,
    isSaved: true,
    comments: [],
  },
];

const INITIAL_PEOPLE: ExplorePerson[] = [
  {
    id: 'user-sunita',
    name: 'Sunita Lama',
    roleLabel: 'Urban planner',
    locationLabel: 'Lalitpur',
    province: 'Bagmati Province',
    category: 'heritage-culture',
    isOnline: true,
    isFollowing: false,
    profileTo: `${ROUTES.profile}/user-sunita`,
  },
  {
    id: 'user-dipendra',
    name: 'Dipendra Karki',
    roleLabel: 'Civic reporter',
    locationLabel: 'Banepa',
    province: 'Bagmati Province',
    category: 'civic-roads',
    isOnline: true,
    isFollowing: false,
    profileTo: `${ROUTES.profile}/user-dipendra`,
  },
  {
    id: 'user-anjali',
    name: 'Anjali Gurung',
    roleLabel: 'Watershed lead',
    locationLabel: 'Pokhara',
    province: 'Gandaki Province',
    category: 'environment',
    isOnline: false,
    isFollowing: true,
    profileTo: `${ROUTES.profile}/user-anjali`,
  },
  {
    id: 'user-nabin',
    name: 'Nabin Karki',
    roleLabel: 'Civic tech organizer',
    locationLabel: 'Biratnagar',
    province: 'Koshi Province',
    category: 'local-economy',
    isOnline: true,
    isFollowing: false,
    profileTo: `${ROUTES.profile}/user-nabin`,
  },
];

export const exploreMockAdapter: ExploreAdapter = {
  isMock: true,

  async fetchExplore(): Promise<ExplorePayload> {
    const communities = await communitiesMockAdapter.fetchCommunities();
    return {
      trending: INITIAL_TRENDING.map((item) => ({ ...item })),
      posts: INITIAL_POSTS.map((post) => ({
        ...post,
        comments: post.comments.map((comment) => ({ ...comment })),
      })),
      communities,
      people: INITIAL_PEOPLE.map((person) => ({ ...person })),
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
