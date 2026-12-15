import type {
  CommunitiesAdapter,
  Community,
  CommunityAnnouncement,
  CommunityDetailPayload,
  CommunityEvent,
  CommunityMember,
  CommunityPost,
  CreateCommunityInput,
  MembershipStatus,
} from '../types';

function createCoverIllustration(
  bgStart: string,
  bgEnd: string,
  accent: string,
  label: string,
): string {
  const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="320" viewBox="0 0 800 320">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgStart}" />
        <stop offset="100%" stop-color="${bgEnd}" />
      </linearGradient>
    </defs>
    <rect width="800" height="320" fill="url(#g)" />
    <path d="M0 245 Q180 185 360 235 T800 215 L800 320 L0 320 Z" fill="${accent}" opacity="0.28" />
    <path d="M0 275 Q240 225 520 270 T800 250 L800 320 L0 320 Z" fill="${accent}" opacity="0.42" />
    <text x="36" y="286" font-family="Inter, sans-serif" font-size="22" font-weight="600" fill="#FFFEF9" opacity="0.92">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const INITIAL_MOCK_COMMUNITIES: Community[] = [];

interface CommunityDetailExtras {
  posts: CommunityPost[];
  announcements: CommunityAnnouncement[];
  members: CommunityMember[];
  events: CommunityEvent[];
  rules: string[];
}

const DEFAULT_RULES = [
  'Keep discussions respectful, factual, and relevant to local members.',
  'Cite official ward notices or firsthand observations for civic alerts.',
  'No spam, unverified rumors, or commercial solicitations.',
];

const INITIAL_DETAIL_EXTRAS: Record<string, CommunityDetailExtras> = {};

let communitiesStore: Community[] = INITIAL_MOCK_COMMUNITIES.map((item) => ({ ...item }));
let detailExtrasStore: Record<string, CommunityDetailExtras> = structuredClone(INITIAL_DETAIL_EXTRAS);

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return base || `community-${Date.now()}`;
}

function getExtrasForCommunity(community: Community): CommunityDetailExtras {
  const existing = detailExtrasStore[community.slug];
  if (existing) {
    return existing;
  }

  return {
    posts: [],
    announcements: community.pinnedAnnouncement ? [community.pinnedAnnouncement] : [],
    members: (community.admins ?? []).map((admin) => ({
      id: admin.id,
      name: admin.name,
      role: 'admin',
      roleLabel: admin.role,
      locationLabel: community.locationLabel,
      joinedAtLabel: 'Community Moderator',
      avatarUrl: admin.avatarUrl,
    })),
    events: [],
    rules: DEFAULT_RULES,
  };
}

const SLUG_ALIASES: Record<string, string> = {
  dhulikhel: 'dhulikhel-community',
  'kathmandu-valley': 'kathmandu-valley-updates',
  'nepal-civic': 'nepal-road-infrastructure',
};

function findCommunityBySlugOrAlias(slug: string): Community | undefined {
  const canonical = SLUG_ALIASES[slug] ?? slug;
  return communitiesStore.find((item) => item.slug === canonical);
}

export const communitiesMockAdapter: CommunitiesAdapter = {
  isMock: true,

  async fetchCommunities(): Promise<Community[]> {
    return communitiesStore.map((item) => ({ ...item }));
  },

  async fetchCommunityBySlug(slug: string): Promise<CommunityDetailPayload | null> {
    const community = findCommunityBySlugOrAlias(slug);
    if (!community) {
      return null;
    }

    const extras = getExtrasForCommunity(community);
    return {
      community: { ...community },
      posts: extras.posts.map((post) => ({
        ...post,
        comments: post.comments.map((comment) => ({ ...comment })),
      })),
      announcements: extras.announcements.map((ann) => ({ ...ann })),
      members: extras.members.map((member) => ({ ...member })),
      events: extras.events.map((eventItem) => ({ ...eventItem })),
      rules: [...extras.rules],
    };
  },

  async fetchCommunityPosts(slug: string): Promise<CommunityPost[]> {
    const community = communitiesStore.find((item) => item.slug === slug);
    if (!community) return [];
    return getExtrasForCommunity(community).posts.map((post) => ({ ...post }));
  },

  async fetchCommunityAnnouncements(slug: string): Promise<CommunityAnnouncement[]> {
    const community = communitiesStore.find((item) => item.slug === slug);
    if (!community) return [];
    return getExtrasForCommunity(community).announcements.map((ann) => ({ ...ann }));
  },

  async fetchCommunityMembers(slug: string): Promise<CommunityMember[]> {
    const community = communitiesStore.find((item) => item.slug === slug);
    if (!community) return [];
    return getExtrasForCommunity(community).members.map((member) => ({ ...member }));
  },

  async fetchCommunityEvents(slug: string): Promise<CommunityEvent[]> {
    const community = communitiesStore.find((item) => item.slug === slug);
    if (!community) return [];
    return getExtrasForCommunity(community).events.map((eventItem) => ({ ...eventItem }));
  },

  async createCommunity(input: CreateCommunityInput): Promise<Community> {
    const baseSlug = toSlug(input.name);
    const exists = communitiesStore.some((item) => item.slug === baseSlug);
    const slug = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const created: Community = {
      id: `comm-${Date.now()}`,
      slug,
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category,
      coverImageUrl: createCoverIllustration(
        '#1E3D33',
        '#355E4E',
        '#E8EFEA',
        input.name.trim(),
      ),
      locationLabel: input.locationLabel.trim(),
      province: input.province,
      memberCount: 1,
      postsPerDay: 0,
      accessType: input.accessType,
      membershipStatus: 'joined',
      admins: [{ id: 'user-creator', name: 'WardWise Citizen', role: 'Creator' }],
    };

    communitiesStore = [created, ...communitiesStore];
    detailExtrasStore = {
      ...detailExtrasStore,
      [created.slug]: {
        posts: [],
        announcements: [],
        members: [
          {
            id: 'user-creator',
            name: 'WardWise Citizen',
            role: 'admin',
            roleLabel: 'Creator',
            locationLabel: created.locationLabel,
            joinedAtLabel: 'Just now',
            isOnline: true,
          },
        ],
        events: [],
        rules: DEFAULT_RULES,
      },
    };
    return { ...created };
  },

  async updateMembership(
    communityId: string,
    nextStatus: MembershipStatus,
  ): Promise<Community> {
    let updatedCommunity: Community | null = null;

    communitiesStore = communitiesStore.map((item) => {
      if (item.id !== communityId) return item;
      const wasJoined = item.membershipStatus === 'joined';
      const willJoin = nextStatus === 'joined';
      const delta = !wasJoined && willJoin ? 1 : wasJoined && !willJoin ? -1 : 0;

      updatedCommunity = {
        ...item,
        membershipStatus: nextStatus,
        memberCount: Math.max(0, item.memberCount + delta),
      };
      return updatedCommunity;
    });

    if (!updatedCommunity) {
      throw new Error('Community not found.');
    }

    return { ...(updatedCommunity as Community) };
  },
};

export function resetCommunitiesMockStore(
  initialCommunities: Community[] = INITIAL_MOCK_COMMUNITIES,
  initialExtras: Record<string, CommunityDetailExtras> = INITIAL_DETAIL_EXTRAS,
): void {
  communitiesStore = initialCommunities.map((item) => ({ ...item }));
  detailExtrasStore = structuredClone(initialExtras);
}
