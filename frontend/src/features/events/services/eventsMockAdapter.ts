import type {
  CreateEventInput,
  EventRsvpStatus,
  EventsAdapter,
  WardEvent,
} from '../types';

function createEventCover(
  bgStart: string,
  bgEnd: string,
  accent: string,
  title: string,
): string {
  const safe = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="360" viewBox="0 0 800 360">
    <defs>
      <linearGradient id="evg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgStart}" />
        <stop offset="100%" stop-color="${bgEnd}" />
      </linearGradient>
    </defs>
    <rect width="800" height="360" fill="url(#evg)" />
    <circle cx="680" cy="80" r="110" fill="${accent}" opacity="0.22" />
    <path d="M0 280 Q220 220 460 270 T800 245 L800 360 L0 360 Z" fill="${accent}" opacity="0.34" />
    <text x="32" y="320" font-family="Inter, sans-serif" font-size="22" font-weight="600" fill="#FFFEF9" opacity="0.92">${safe}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseDateBadge(dateIso: string): { day: string; month: string } {
  const parts = dateIso.split('-');
  if (parts.length === 3) {
    const monthIndex = Number.parseInt(parts[1], 10) - 1;
    const dayNum = Number.parseInt(parts[2], 10);
    if (!Number.isNaN(monthIndex) && !Number.isNaN(dayNum) && MONTH_SHORT[monthIndex]) {
      return {
        day: String(dayNum),
        month: MONTH_SHORT[monthIndex],
      };
    }
  }
  return { day: '15', month: 'Dec' };
}

const INITIAL_MOCK_EVENTS: WardEvent[] = [];

let eventsStore: WardEvent[] = INITIAL_MOCK_EVENTS.map((item) => ({
  ...item,
  community: item.community ? { ...item.community } : undefined,
}));

function toSlug(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return base || `event-${Date.now()}`;
}

export const eventsMockAdapter: EventsAdapter = {
  isMock: true,

  async fetchEvents(): Promise<WardEvent[]> {
    return eventsStore.map((item) => ({
      ...item,
      community: item.community ? { ...item.community } : undefined,
    }));
  },

  async updateRsvp(eventId: string, nextStatus: EventRsvpStatus): Promise<WardEvent> {
    let updated: WardEvent | null = null;

    eventsStore = eventsStore.map((item) => {
      if (item.id !== eventId) return item;
      const prevStatus = item.rsvpStatus;
      if (prevStatus === nextStatus) {
        updated = { ...item };
        return item;
      }

      let goingCount = item.goingCount;
      let interestedCount = item.interestedCount;

      if (prevStatus === 'going') goingCount = Math.max(0, goingCount - 1);
      if (prevStatus === 'interested') interestedCount = Math.max(0, interestedCount - 1);

      if (nextStatus === 'going') goingCount += 1;
      if (nextStatus === 'interested') interestedCount += 1;

      updated = {
        ...item,
        rsvpStatus: nextStatus,
        goingCount,
        interestedCount,
      };
      return updated;
    });

    if (!updated) {
      throw new Error('Event not found.');
    }

    return { ...(updated as WardEvent) };
  },

  async createEvent(input: CreateEventInput): Promise<WardEvent> {
    const { day, month } = parseDateBadge(input.dateIso);
    const created: WardEvent = {
      id: `event-${Date.now()}`,
      slug: `${toSlug(input.title)}-${Date.now().toString().slice(-4)}`,
      title: input.title.trim(),
      description: input.description.trim(),
      coverImageUrl: createEventCover('#1E3D33', '#355E4E', '#E8EFEA', input.title.trim()),
      category: input.category,
      dateIso: input.dateIso,
      day,
      month,
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      venue: input.venue.trim(),
      locationLabel: input.locationLabel.trim(),
      province: input.province,
      organizerName: input.organizerName.trim(),
      organizerRole: 'Host',
      goingCount: 1,
      interestedCount: 0,
      rsvpStatus: 'going',
    };

    eventsStore = [created, ...eventsStore];
    return { ...created };
  },
};

export function resetEventsMockStore(initialEvents: WardEvent[] = INITIAL_MOCK_EVENTS): void {
  eventsStore = initialEvents.map((item) => ({
    ...item,
    community: item.community ? { ...item.community } : undefined,
  }));
}
