import { ROUTES } from '@/app/routes';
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

const INITIAL_MOCK_COMMUNITIES: Community[] = [
  {
    id: 'comm-kathmandu-valley',
    slug: 'kathmandu-valley-updates',
    name: 'Kathmandu Valley Updates',
    description:
      'Public transit updates, Ring Road notices, municipal schedules, and neighborhood discussions across Kathmandu, Lalitpur, and Bhaktapur.',
    category: 'local',
    coverImageUrl: createCoverIllustration(
      '#1E3D33',
      '#355E4E',
      '#E8EFEA',
      'Kathmandu Valley Updates',
    ),
    locationLabel: 'Kathmandu, Lalitpur & Bhaktapur',
    province: 'Bagmati Province',
    memberCount: 12900,
    postsPerDay: 54,
    accessType: 'public',
    membershipStatus: 'joined',
    admins: [
      { id: 'admin-1', name: 'Suman Maharjan', role: 'Valley Moderator' },
      { id: 'admin-2', name: 'Pratima Tuladhar', role: 'Transit Coordinator' },
    ],
    pinnedAnnouncement: {
      id: 'ann-ktm-1',
      title: 'Electric Bus Route Expansion Feedback Window',
      body: 'Share peak-hour boarding feedback for the new Ring Road electric shuttle stops before Friday 5 PM.',
      postedAtLabel: 'Pinned · 3h ago',
      authorName: 'Pratima Tuladhar',
      authorRole: 'Transit Coordinator',
      isPinned: true,
    },
  },
  {
    id: 'comm-nepal-roads',
    slug: 'nepal-road-infrastructure',
    name: 'Nepal Road & Infrastructure',
    description:
      'Verified highway advisories, landslide alerts, bridge maintenance notices, and civic roadworks tracking across all seven provinces.',
    category: 'civic',
    coverImageUrl: createCoverIllustration(
      '#2E4C40',
      '#545750',
      '#C99A2E',
      'Nepal Road & Infrastructure',
    ),
    locationLabel: 'Nationwide Highways',
    province: 'Bagmati Province',
    memberCount: 18200,
    postsPerDay: 41,
    accessType: 'restricted',
    membershipStatus: 'not_joined',
    admins: [{ id: 'admin-3', name: 'Bikash Thapa', role: 'Civic Data Editor' }],
    pinnedAnnouncement: {
      id: 'ann-road-1',
      title: 'Monsoon & Winter Highway Verification Guidelines',
      body: 'Include kilometer markers, timestamps, and clear photos when submitting highway closure updates.',
      postedAtLabel: 'Pinned · 1d ago',
      authorName: 'Bikash Thapa',
      authorRole: 'Civic Data Editor',
      isPinned: true,
    },
  },
  {
    id: 'comm-dhulikhel',
    slug: 'dhulikhel-community',
    name: 'Dhulikhel Community',
    description:
      'Local municipal announcements, ward water supply schedules, trail cleanups, and neighborhood events for Dhulikhel residents.',
    category: 'local',
    coverImageUrl: createCoverIllustration(
      '#1E3D33',
      '#466D5E',
      '#DDD7C7',
      'Dhulikhel Community',
    ),
    locationLabel: 'Dhulikhel, Kavrepalanchok',
    province: 'Bagmati Province',
    memberCount: 4280,
    postsPerDay: 38,
    accessType: 'public',
    membershipStatus: 'joined',
    admins: [{ id: 'admin-4', name: 'Ramesh Adhikari', role: 'Ward 4 Coordinator' }],
    pinnedAnnouncement: {
      id: 'ann-dhl-1',
      title: 'Ward 4 Drinking Water & Winter Road Maintenance Schedule',
      body: 'Municipal water distribution runs 6:00–9:00 AM on odd days. Report pipe leaks via Hello Sarkar.',
      postedAtLabel: 'Pinned · 5h ago',
      authorName: 'Ramesh Adhikari',
      authorRole: 'Ward 4 Coordinator',
      isPinned: true,
    },
  },
  {
    id: 'comm-pokhara-lakes',
    slug: 'pokhara-phewa-conservation',
    name: 'Pokhara & Phewa Conservation',
    description:
      'Lake watershed cleanups, urban tree-planting drives, waste segregation guides, and eco-tourism volunteers in Kaski.',
    category: 'environment',
    coverImageUrl: createCoverIllustration(
      '#245347',
      '#3E9B6B',
      '#E8EFEA',
      'Pokhara & Phewa Conservation',
    ),
    locationLabel: 'Pokhara, Kaski',
    province: 'Gandaki Province',
    memberCount: 6150,
    postsPerDay: 19,
    accessType: 'public',
    membershipStatus: 'not_joined',
    admins: [{ id: 'admin-5', name: 'Anjali Gurung', role: 'Watershed Lead' }],
  },
  {
    id: 'comm-ku-students',
    slug: 'ku-students-community',
    name: 'KU Students Community',
    description:
      'Campus shuttle timetables, academic calendar reminders, lab equipment sharing, and student club events at Kathmandu University.',
    category: 'education',
    coverImageUrl: createCoverIllustration(
      '#1E3D33',
      '#2D4F43',
      '#6EE7B7',
      'KU Students Community',
    ),
    locationLabel: '28 Kilo, Dhulikhel',
    province: 'Bagmati Province',
    memberCount: 5400,
    postsPerDay: 27,
    accessType: 'private',
    membershipStatus: 'not_joined',
    admins: [{ id: 'admin-6', name: 'Prakash Shrestha', role: 'Student Council' }],
  },
  {
    id: 'comm-biratnagar-tech',
    slug: 'eastern-nepal-civic-tech',
    name: 'Eastern Nepal Civic Tech',
    description:
      'Open-data builders, municipal digitization volunteers, and local software meetups across Biratnagar, Dharan, and Itahari.',
    category: 'technology',
    coverImageUrl: createCoverIllustration(
      '#181A17',
      '#1E3D33',
      '#6EE7B7',
      'Eastern Nepal Civic Tech',
    ),
    locationLabel: 'Biratnagar & Dharan',
    province: 'Koshi Province',
    memberCount: 3120,
    postsPerDay: 14,
    accessType: 'public',
    membershipStatus: 'not_joined',
    admins: [{ id: 'admin-7', name: 'Nabin Karki', role: 'Organizer' }],
  },
  {
    id: 'comm-lumbini-heritage',
    slug: 'lumbini-heritage-culture',
    name: 'Lumbini Heritage & Culture',
    description:
      'Preserving heritage trails, festival calendars, local artisans, and cultural documentation across Rupandehi and Kapilvastu.',
    category: 'culture',
    coverImageUrl: createCoverIllustration(
      '#4A3B28',
      '#1E3D33',
      '#C99A2E',
      'Lumbini Heritage & Culture',
    ),
    locationLabel: 'Bhairahawa & Lumbini',
    province: 'Lumbini Province',
    memberCount: 2890,
    postsPerDay: 11,
    accessType: 'public',
    membershipStatus: 'not_joined',
  },
  {
    id: 'comm-janakpur-agri',
    slug: 'janakpur-water-agri-network',
    name: 'Janakpur Water & Civic Forum',
    description:
      'Irrigation updates, ward drainage maintenance, and seasonal market coordination for Dhanusha and neighboring municipalities.',
    category: 'civic',
    coverImageUrl: createCoverIllustration(
      '#26463B',
      '#4B5A4F',
      '#DDD7C7',
      'Janakpur Water & Civic Forum',
    ),
    locationLabel: 'Janakpurdham, Dhanusha',
    province: 'Madhesh Province',
    memberCount: 3640,
    postsPerDay: 16,
    accessType: 'restricted',
    membershipStatus: 'request_pending',
  },
  {
    id: 'comm-dhangadhi-youth',
    slug: 'far-west-scholars-educators',
    name: 'Far-West Scholars & Educators',
    description:
      'Scholarship alerts, community library drives, and teacher resource exchanges across Kailali and Kanchanpur.',
    category: 'education',
    coverImageUrl: createCoverIllustration(
      '#1E3D33',
      '#3B5B50',
      '#E8EFEA',
      'Far-West Scholars & Educators',
    ),
    locationLabel: 'Dhangadhi, Kailali',
    province: 'Sudurpashchim Province',
    memberCount: 2140,
    postsPerDay: 9,
    accessType: 'private',
    membershipStatus: 'not_joined',
  },
  {
    id: 'comm-karnali-climate',
    slug: 'karnali-trail-climate-watch',
    name: 'Karnali Trail & Climate Watch',
    description:
      'Weather advisories, reforestation logs, and solar microgrid community updates for Surkhet and Jumla.',
    category: 'environment',
    coverImageUrl: createCoverIllustration(
      '#223E34',
      '#496559',
      '#3E9B6B',
      'Karnali Trail & Climate Watch',
    ),
    locationLabel: 'Birendranagar, Surkhet',
    province: 'Karnali Province',
    memberCount: 1780,
    postsPerDay: 8,
    accessType: 'public',
    membershipStatus: 'not_joined',
  },
];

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

const INITIAL_DETAIL_EXTRAS: Record<string, CommunityDetailExtras> = {
  'kathmandu-valley-updates': {
    posts: [
      {
        id: 'ktm-post-1',
        author: {
          id: 'user-suman',
          name: 'Suman Maharjan',
          profileTo: `${ROUTES.profile}/user-suman`,
        },
        community: {
          id: 'comm-kathmandu-valley',
          name: 'Kathmandu Valley Updates',
          to: `${ROUTES.communities}/kathmandu-valley-updates`,
        },
        createdAtLabel: '42m ago',
        locationLabel: 'Patan Dhoka, Lalitpur',
        visibility: 'community',
        content:
          'Morning electric shuttle frequency on the Lagankhel–Ratnapark corridor improved to 12-minute intervals today. Commuters near Jawalakhel report smoother boarding.',
        likeCount: 64,
        commentCount: 2,
        shareCount: 9,
        isLiked: false,
        isSaved: false,
        comments: [
          {
            id: 'ktm-c1',
            authorName: 'Pratima Tuladhar',
            createdAtLabel: '28m ago',
            text: 'Thanks for confirming! We are logging peak wait times all week.',
          },
          {
            id: 'ktm-c2',
            authorName: 'Aarav Shrestha',
            createdAtLabel: '14m ago',
            text: 'Evening return bus at 5:30 PM was also right on schedule.',
          },
        ],
      },
      {
        id: 'ktm-post-2',
        author: {
          id: 'user-pratima',
          name: 'Pratima Tuladhar',
          profileTo: `${ROUTES.profile}/user-pratima`,
        },
        community: {
          id: 'comm-kathmandu-valley',
          name: 'Kathmandu Valley Updates',
          to: `${ROUTES.communities}/kathmandu-valley-updates`,
        },
        createdAtLabel: '3h ago',
        locationLabel: 'Koteshwor, Kathmandu',
        visibility: 'community',
        content:
          'Pedestrian footpath resurfacing near Tinkune bridge is underway between 9 PM and 5 AM. Daytime traffic remains open on both lanes.',
        likeCount: 38,
        commentCount: 0,
        shareCount: 5,
        isLiked: true,
        isSaved: false,
        comments: [],
      },
    ],
    announcements: [
      {
        id: 'ann-ktm-1',
        title: 'Electric Bus Route Expansion Feedback Window',
        body: 'Share peak-hour boarding feedback for the new Ring Road electric shuttle stops before Friday 5 PM.',
        postedAtLabel: 'Pinned · 3h ago',
        authorName: 'Pratima Tuladhar',
        authorRole: 'Transit Coordinator',
        isPinned: true,
      },
      {
        id: 'ann-ktm-2',
        title: 'Weekly Ward Waste Segregation Reminder',
        body: 'Compostable organic collection runs Tuesday and Friday mornings across Kathmandu Ward 10 and Lalitpur Ward 3.',
        postedAtLabel: '2d ago',
        authorName: 'Suman Maharjan',
        authorRole: 'Valley Moderator',
        isPinned: false,
      },
    ],
    members: [
      {
        id: 'm-ktm-1',
        name: 'Suman Maharjan',
        role: 'admin',
        roleLabel: 'Valley Moderator',
        locationLabel: 'Patan, Lalitpur',
        joinedAtLabel: 'Founder · 2024',
        isOnline: true,
        profileTo: `${ROUTES.profile}/user-suman`,
      },
      {
        id: 'm-ktm-2',
        name: 'Pratima Tuladhar',
        role: 'moderator',
        roleLabel: 'Transit Coordinator',
        locationLabel: 'Asan, Kathmandu',
        joinedAtLabel: 'Joined Jan 2025',
        isOnline: true,
        profileTo: `${ROUTES.profile}/user-pratima`,
      },
      {
        id: 'm-ktm-3',
        name: 'Sunita Lama',
        role: 'member',
        locationLabel: 'Kathmandu Valley',
        joinedAtLabel: 'Joined Mar 2025',
        isOnline: true,
        profileTo: ROUTES.profile,
      },
      {
        id: 'm-ktm-4',
        name: 'Aarav Shrestha',
        role: 'member',
        locationLabel: 'Bhaktapur',
        joinedAtLabel: 'Joined Jun 2025',
      },
    ],
    events: [
      {
        id: 'ev-ktm-1',
        day: '14',
        month: 'Dec',
        title: 'Kathmandu Civic Tech & Transit Open Forum',
        dateTimeLabel: '10:00 AM – 12:30 PM',
        locationLabel: 'Pulchowk Campus Hall, Lalitpur',
        attendeesCount: 84,
      },
      {
        id: 'ev-ktm-2',
        day: '20',
        month: 'Dec',
        title: 'Bagmati Riverbank Morning Cleanup',
        dateTimeLabel: '7:00 AM – 9:30 AM',
        locationLabel: 'Shankhamul Park, Kathmandu',
        attendeesCount: 112,
      },
    ],
    rules: [
      'Include exact intersection or ward names for traffic and utility updates.',
      'Avoid posting unverified accident rumors without official confirmation.',
      'Keep transit and municipal discussions constructive and solution-focused.',
    ],
  },
  'nepal-road-infrastructure': {
    posts: [
      {
        id: 'road-post-1',
        author: {
          id: 'user-bikash',
          name: 'Bikash Thapa',
          profileTo: `${ROUTES.profile}/user-bikash`,
        },
        community: {
          id: 'comm-nepal-roads',
          name: 'Nepal Road & Infrastructure',
          to: `${ROUTES.communities}/nepal-road-infrastructure`,
        },
        createdAtLabel: '1h ago',
        locationLabel: 'Mugling–Narayangadh Corridor',
        visibility: 'public',
        content:
          'Single-lane slope stabilization near Tuin Khola is clearing ahead of schedule. Expect 15-minute alternating holds until 4:00 PM today.',
        likeCount: 118,
        commentCount: 1,
        shareCount: 44,
        isLiked: false,
        isSaved: true,
        comments: [
          {
            id: 'road-c1',
            authorName: 'Dipendra Gurung',
            createdAtLabel: '35m ago',
            text: 'Crossed Mugling 10 minutes ago; queue is moving steadily now.',
          },
        ],
      },
    ],
    announcements: [
      {
        id: 'ann-road-1',
        title: 'Monsoon & Winter Highway Verification Guidelines',
        body: 'Include kilometer markers, timestamps, and clear photos when submitting highway closure updates.',
        postedAtLabel: 'Pinned · 1d ago',
        authorName: 'Bikash Thapa',
        authorRole: 'Civic Data Editor',
        isPinned: true,
      },
    ],
    members: [
      {
        id: 'm-road-1',
        name: 'Bikash Thapa',
        role: 'admin',
        roleLabel: 'Civic Data Editor',
        locationLabel: 'Kathmandu',
        joinedAtLabel: 'Founder · 2024',
        isOnline: true,
      },
      {
        id: 'm-road-2',
        name: 'Dipendra Gurung',
        role: 'moderator',
        roleLabel: 'Highway Verifier',
        locationLabel: 'Chitwan',
        joinedAtLabel: 'Joined Feb 2025',
      },
    ],
    events: [
      {
        id: 'ev-road-1',
        day: '18',
        month: 'Dec',
        title: 'Provincial Highway Safety Mapping Workshop',
        dateTimeLabel: '2:00 PM – 4:00 PM',
        locationLabel: 'Online · Nationwide',
        attendeesCount: 146,
      },
    ],
    rules: [
      'Every highway closure report must state road name, nearest landmark, and observation time.',
      'Mark unconfirmed reports clearly before moderator verification.',
      'Do not share driver license plates or private vehicle details.',
    ],
  },
  'dhulikhel-community': {
    posts: [
      {
        id: 'dhl-post-1',
        author: {
          id: 'user-ramesh',
          name: 'Ramesh Adhikari',
          profileTo: `${ROUTES.profile}/user-ramesh`,
        },
        community: {
          id: 'comm-dhulikhel',
          name: 'Dhulikhel Community',
          to: `${ROUTES.communities}/dhulikhel-community`,
        },
        createdAtLabel: '2h ago',
        locationLabel: 'Dhulikhel Ward 4',
        visibility: 'community',
        content:
          'Reminder: Ward 4 winter trail cleanup meets Saturday at 7:30 AM at Dhulikhel Bazaar Chowk. Gloves and collection bags will be provided at the ward booth.',
        likeCount: 47,
        commentCount: 1,
        shareCount: 12,
        isLiked: true,
        isSaved: false,
        comments: [
          {
            id: 'dhl-c1',
            authorName: 'Anjali Tamang',
            createdAtLabel: '1h ago',
            text: 'Count me in! Bringing two neighbors from Kali Devi trail.',
          },
        ],
      },
    ],
    announcements: [
      {
        id: 'ann-dhl-1',
        title: 'Ward 4 Drinking Water & Winter Road Maintenance Schedule',
        body: 'Municipal water distribution runs 6:00–9:00 AM on odd days. Report pipe leaks via Hello Sarkar.',
        postedAtLabel: 'Pinned · 5h ago',
        authorName: 'Ramesh Adhikari',
        authorRole: 'Ward 4 Coordinator',
        isPinned: true,
      },
    ],
    members: [
      {
        id: 'm-dhl-1',
        name: 'Ramesh Adhikari',
        role: 'admin',
        roleLabel: 'Ward 4 Coordinator',
        locationLabel: 'Dhulikhel, Kavre',
        joinedAtLabel: 'Founder · 2024',
        isOnline: true,
      },
      {
        id: 'm-dhl-2',
        name: 'Anjali Tamang',
        role: 'member',
        locationLabel: 'Dhulikhel',
        joinedAtLabel: 'Joined Jan 2025',
        isOnline: true,
      },
    ],
    events: [
      {
        id: 'ev-dhl-1',
        day: '12',
        month: 'Dec',
        title: 'Dhulikhel Community Winter Meetup & Trail Cleanup',
        dateTimeLabel: '7:30 AM – 10:30 AM',
        locationLabel: 'Dhulikhel Bazaar Chowk',
        attendeesCount: 64,
      },
    ],
    rules: [
      'Share ward number when reporting water or street lighting issues.',
      'Respect local heritage trail guidelines during community cleanups.',
      'Use Hello Sarkar handoff for formal municipal complaints.',
    ],
  },
  'pokhara-phewa-conservation': {
    posts: [
      {
        id: 'pkr-post-1',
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
        createdAtLabel: '4h ago',
        locationLabel: 'Lakeside, Pokhara',
        visibility: 'public',
        content:
          'Volunteers removed 320 kg of invasive water hyacinth along the northern Phewa inlet this morning. Big thanks to the local boatmen association for ferrying tools.',
        likeCount: 93,
        commentCount: 1,
        shareCount: 19,
        isLiked: false,
        isSaved: false,
        comments: [
          {
            id: 'pkr-c1',
            authorName: 'Manoj Pun',
            createdAtLabel: '2h ago',
            text: 'Great teamwork! Are we composting the cleared biomass near Pame?',
          },
        ],
      },
    ],
    announcements: [
      {
        id: 'ann-pkr-1',
        title: 'December Watershed Volunteer Roster Open',
        body: 'Sign up for Saturday morning shoreline monitoring teams in Ward 6 and Ward 18.',
        postedAtLabel: '1d ago',
        authorName: 'Anjali Gurung',
        authorRole: 'Watershed Lead',
        isPinned: true,
      },
    ],
    members: [
      {
        id: 'm-pkr-1',
        name: 'Anjali Gurung',
        role: 'admin',
        roleLabel: 'Watershed Lead',
        locationLabel: 'Pokhara, Kaski',
        joinedAtLabel: 'Founder · 2024',
        isOnline: true,
      },
      {
        id: 'm-pkr-2',
        name: 'Manoj Pun',
        role: 'moderator',
        roleLabel: 'Cleanup Coordinator',
        locationLabel: 'Pame, Kaski',
        joinedAtLabel: 'Joined Apr 2025',
      },
    ],
    events: [
      {
        id: 'ev-pkr-1',
        day: '15',
        month: 'Dec',
        title: 'Phewa Northern Inlet Cleanup & Bird Count',
        dateTimeLabel: '6:45 AM – 9:30 AM',
        locationLabel: 'Khapaudi Boat Landing, Pokhara',
        attendeesCount: 52,
      },
    ],
    rules: [
      'Coordinate cleanup drops with Pokhara Metropolitan waste collection points.',
      'Follow lakeside wildlife observation distance guidelines.',
      'Welcome visiting students and eco-volunteers.',
    ],
  },
  'ku-students-community': {
    posts: [
      {
        id: 'ku-post-1',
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
        visibility: 'community',
        content:
          'Our civil engineering department published open-access air quality sensor readings for November–December. Full CSV logs are pinned on the lab board.',
        likeCount: 74,
        commentCount: 0,
        shareCount: 15,
        isLiked: false,
        isSaved: false,
        comments: [],
      },
    ],
    announcements: [
      {
        id: 'ann-ku-1',
        title: 'Winter Exam Shuttle Schedule',
        body: 'Extra morning buses depart Banepa and Koteshwor at 7:15 AM during finals week.',
        postedAtLabel: '6h ago',
        authorName: 'Prakash Shrestha',
        authorRole: 'Student Council',
        isPinned: true,
      },
    ],
    members: [
      {
        id: 'm-ku-1',
        name: 'Prakash Shrestha',
        role: 'admin',
        roleLabel: 'Student Council',
        locationLabel: '28 Kilo, Kavre',
        joinedAtLabel: 'Joined 2024',
        isOnline: true,
      },
    ],
    events: [
      {
        id: 'ev-ku-1',
        day: '16',
        month: 'Dec',
        title: 'KU Student Winter Project Showcase',
        dateTimeLabel: '2:00 PM – 5:00 PM',
        locationLabel: 'CV Raman Auditorium, 28 Kilo',
        attendeesCount: 152,
      },
    ],
    rules: [
      'Keep academic resource sharing compliant with university policies.',
      'Tag department names on lab or shuttle notices.',
    ],
  },
  'eastern-nepal-civic-tech': {
    posts: [
      {
        id: 'etech-post-1',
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
        createdAtLabel: '5h ago',
        locationLabel: 'Biratnagar, Morang',
        visibility: 'public',
        content:
          'Published an open Nepali-Unicode ward boundary lookup dataset for Morang and Sunsari municipalities. Looking for contributors to verify ward codes.',
        likeCount: 51,
        commentCount: 0,
        shareCount: 14,
        isLiked: false,
        isSaved: false,
        comments: [],
      },
    ],
    announcements: [],
    members: [
      {
        id: 'm-etech-1',
        name: 'Nabin Karki',
        role: 'admin',
        roleLabel: 'Organizer',
        locationLabel: 'Biratnagar',
        joinedAtLabel: 'Founder · 2025',
        isOnline: true,
      },
    ],
    events: [],
    rules: DEFAULT_RULES,
  },
  'karnali-trail-climate-watch': {
    // Intentionally sparse community to demonstrate honest empty states cleanly
    posts: [],
    announcements: [],
    members: [
      {
        id: 'm-kar-1',
        name: 'Kamala Rokaya',
        role: 'admin',
        roleLabel: 'Regional Coordinator',
        locationLabel: 'Birendranagar, Surkhet',
        joinedAtLabel: 'Founder · 2025',
      },
    ],
    events: [],
    rules: DEFAULT_RULES,
  },
};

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

export function resetCommunitiesMockStore(): void {
  communitiesStore = INITIAL_MOCK_COMMUNITIES.map((item) => ({ ...item }));
  detailExtrasStore = structuredClone(INITIAL_DETAIL_EXTRAS);
}
