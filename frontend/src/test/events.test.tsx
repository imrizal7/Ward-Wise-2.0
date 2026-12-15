import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { AppLayout } from '@/components/layout';
import {
  ConnectedEventsRightSidebar,
  EventsPage,
  EventsProvider,
  eventsMockAdapter,
  resetEventsMockStore,
  type EventsAdapter,
  type WardEvent,
} from '@/features/events';
import type { UserSummary } from '@/types/common';

const TEST_EVENTS: WardEvent[] = [
  {
    id: 'ev-1',
    slug: 'dhulikhel-trail-cleanup',
    title: 'Dhulikhel Community Winter Meetup & Ward 4 Trail Cleanup',
    description: 'Annual winter trail clearing and meetup.',
    coverImageUrl: '',
    isFeatured: true,
    category: 'environment',
    dateIso: '2026-12-20',
    day: '20',
    month: 'Dec',
    startTime: '08:00 AM',
    endTime: '12:00 PM',
    venue: 'Dhulikhel Bazaar Chowk',
    locationLabel: 'Dhulikhel, Kavrepalanchok',
    province: 'Bagmati Province',
    organizerName: 'Ward 4 Community Committee',
    organizerRole: 'Host',
    goingCount: 64,
    interestedCount: 118,
    rsvpStatus: 'going',
  },
  {
    id: 'ev-2',
    slug: 'kathmandu-civic-tech',
    title: 'Kathmandu Civic Tech & Transit Open Forum',
    description: 'Open discussion on transit data.',
    coverImageUrl: '',
    isFeatured: false,
    category: 'civic',
    dateIso: '2026-12-22',
    day: '22',
    month: 'Dec',
    startTime: '10:00 AM',
    endTime: '01:00 PM',
    venue: 'City Hall',
    locationLabel: 'Kathmandu',
    province: 'Bagmati Province',
    organizerName: 'Civic Tech Forum',
    organizerRole: 'Host',
    goingCount: 42,
    interestedCount: 50,
    rsvpStatus: 'none',
  },
  {
    id: 'ev-3',
    slug: 'biratnagar-open-data',
    title: 'Biratnagar Municipal Open Data Sprint',
    description: 'Municipal open data sprint.',
    coverImageUrl: '',
    isFeatured: false,
    category: 'civic',
    dateIso: '2026-12-24',
    day: '24',
    month: 'Dec',
    startTime: '09:00 AM',
    endTime: '04:00 PM',
    venue: 'IT Park',
    locationLabel: 'Biratnagar, Morang',
    province: 'Koshi Province',
    organizerName: 'Koshi Tech',
    organizerRole: 'Host',
    goingCount: 30,
    interestedCount: 40,
    rsvpStatus: 'none',
  },
  {
    id: 'ev-4',
    slug: 'phewa-cleanup',
    title: 'Phewa Northern Inlet Cleanup & Bird Count',
    description: 'Volunteer cleanup and bird count.',
    coverImageUrl: '',
    isFeatured: false,
    category: 'environment',
    dateIso: '2026-12-25',
    day: '25',
    month: 'Dec',
    startTime: '07:00 AM',
    endTime: '11:00 AM',
    venue: 'Lakeside',
    locationLabel: 'Pokhara, Kaski',
    province: 'Gandaki Province',
    organizerName: 'Pokhara Conservation',
    organizerRole: 'Host',
    goingCount: 15,
    interestedCount: 25,
    rsvpStatus: 'interested',
  },
  {
    id: 'ev-5',
    slug: 'lumbini-fair',
    title: 'Lumbini Heritage Trail & Local Artisan Fair',
    description: 'Heritage fair and local crafts.',
    coverImageUrl: '',
    isFeatured: false,
    category: 'culture',
    dateIso: '2026-12-28',
    day: '28',
    month: 'Dec',
    startTime: '10:00 AM',
    endTime: '06:00 PM',
    venue: 'Monastic Zone',
    locationLabel: 'Lumbini, Rupandehi',
    province: 'Lumbini Province',
    organizerName: 'Heritage Society',
    organizerRole: 'Host',
    goingCount: 50,
    interestedCount: 75,
    rsvpStatus: 'none',
  },
];

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

function renderEvents(adapter: EventsAdapter = eventsMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <EventsProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedEventsRightSidebar />}
          >
            <EventsPage currentUser={TEST_USER} />
          </AppLayout>
        </EventsProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Events Discovery Feature (Phase 4)', () => {
  beforeEach(() => {
    resetEventsMockStore(TEST_EVENTS);
  });

  it('renders loading state, featured event, upcoming events across Nepal, and Your upcoming events sidebar', async () => {
    renderEvents();

    expect(screen.getByLabelText('Loading events')).toBeInTheDocument();

    const featured = await screen.findByLabelText('Featured event');
    expect(
      within(featured).getByText('Dhulikhel Community Winter Meetup & Ward 4 Trail Cleanup'),
    ).toBeInTheDocument();
    expect(screen.getByText('Kathmandu Civic Tech & Transit Open Forum')).toBeInTheDocument();
    expect(screen.getByText('Biratnagar Municipal Open Data Sprint')).toBeInTheDocument();

    const sidebar = screen.getByLabelText('Your upcoming events');
    expect(
      within(sidebar).getByText('Dhulikhel Community Winter Meetup & Ward 4 Trail Cleanup'),
    ).toBeInTheDocument();
    expect(
      within(sidebar).getByText('Phewa Northern Inlet Cleanup & Bird Count'),
    ).toBeInTheDocument();
  });

  it('filters events by search query, category, and province, and clears filters', async () => {
    renderEvents();
    await screen.findByLabelText('Upcoming events');

    fireEvent.change(screen.getByPlaceholderText(/search events, venues, organizers/i), {
      target: { value: 'Biratnagar' },
    });
    expect(screen.getByText('Biratnagar Municipal Open Data Sprint')).toBeInTheDocument();
    expect(
      screen.queryByText('Kathmandu Civic Tech & Transit Open Forum'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Kathmandu Civic Tech & Transit Open Forum')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Culture & Heritage' }));
    expect(screen.getByText('Lumbini Heritage Trail & Local Artisan Fair')).toBeInTheDocument();
    expect(
      screen.queryByText('Biratnagar Municipal Open Data Sprint'),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by province'), {
      target: { value: 'Sudurpashchim Province' },
    });
    expect(screen.getByText('No matching events found')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(screen.getByText('Kathmandu Civic Tech & Transit Open Forum')).toBeInTheDocument();
  });

  it('updates RSVP status and attendance counts consistently without duplicate counting', async () => {
    renderEvents();
    const featured = await screen.findByLabelText('Featured event');

    // Initial featured event: Going (64), Interested (118), status = going
    const goingBtn = within(featured).getByRole('button', { name: /Going · 64/i });
    const interestedBtn = within(featured).getByRole('button', { name: /Interested · 118/i });

    // Switch from Going -> Interested: goingCount 64 -> 63, interestedCount 118 -> 119
    fireEvent.click(interestedBtn);
    await waitFor(() => {
      expect(within(featured).getByRole('button', { name: /Going · 63/i })).toBeInTheDocument();
      expect(
        within(featured).getByRole('button', { name: /Interested · 119/i }),
      ).toBeInTheDocument();
    });

    // Click Interested again to cancel RSVP -> 118
    fireEvent.click(within(featured).getByRole('button', { name: /Interested · 119/i }));
    await waitFor(() => {
      expect(
        within(featured).getByRole('button', { name: /Interested · 118/i }),
      ).toBeInTheDocument();
    });

    // Click Going -> 64
    fireEvent.click(goingBtn);
    await waitFor(() => {
      expect(within(featured).getByRole('button', { name: /Going · 64/i })).toBeInTheDocument();
    });
  });

  it('opens Event Detail modal, supports RSVP and Share, and closes cleanly', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    renderEvents();
    const featured = await screen.findByLabelText('Featured event');

    fireEvent.click(within(featured).getByRole('button', { name: 'Event details' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Dhulikhel Bazaar Chowk, Dhulikhel, Kavrepalanchok (Bagmati Province)')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Share' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent(/copied to clipboard/i);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close event details' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('validates and creates a new session event via Host Event modal', async () => {
    renderEvents();
    await screen.findByLabelText('Upcoming events');

    fireEvent.click(screen.getByRole('button', { name: /host event/i }));
    const dialog = screen.getByRole('dialog');

    // Submit empty -> validation errors
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish Session Event' }));
    expect(
      within(dialog).getByText('Event title must be at least 4 characters.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Venue is required.')).toBeInTheDocument();

    // Fill valid fields
    fireEvent.change(within(dialog).getByLabelText('Event Title'), {
      target: { value: 'Surkhet Solar Microgrid Meetup' },
    });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'Community workshop on rural solar battery maintenance and safety.' },
    });
    fireEvent.change(within(dialog).getByLabelText('Venue'), {
      target: { value: 'Birendranagar Town Hall' },
    });
    fireEvent.change(within(dialog).getByLabelText('Municipality / District'), {
      target: { value: 'Birendranagar, Surkhet' },
    });
    fireEvent.change(within(dialog).getByLabelText('Province'), {
      target: { value: 'Karnali Province' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish Session Event' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      within(screen.getByLabelText('Upcoming events')).getByText(
        'Surkhet Solar Microgrid Meetup',
      ),
    ).toBeInTheDocument();
  });

  it('handles empty dataset and error state with retry', async () => {
    const emptyAdapter: EventsAdapter = {
      isMock: true,
      fetchEvents: vi.fn().mockResolvedValue([]),
      updateRsvp: eventsMockAdapter.updateRsvp,
      createEvent: eventsMockAdapter.createEvent,
    };

    const { unmount } = renderEvents(emptyAdapter);
    expect(await screen.findByText('No upcoming events scheduled')).toBeInTheDocument();
    unmount();

    const fetchEvents = vi
      .fn()
      .mockRejectedValueOnce(new Error('Events API offline'))
      .mockImplementationOnce(() => eventsMockAdapter.fetchEvents());

    const flakyAdapter: EventsAdapter = {
      isMock: true,
      fetchEvents,
      updateRsvp: eventsMockAdapter.updateRsvp,
      createEvent: eventsMockAdapter.createEvent,
    };

    renderEvents(flakyAdapter);

    expect(await screen.findByRole('alert')).toHaveTextContent('Events API offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Upcoming events')).toBeInTheDocument();
    });
  });
});
