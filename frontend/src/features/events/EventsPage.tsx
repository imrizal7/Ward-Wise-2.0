import { useContext, useState } from 'react';
import { ROUTES } from '@/app/routes';
import { Card } from '@/components/common';
import type { UserSummary } from '@/types/common';
import { EventCard } from './components/EventCard';
import { EventDetailModal } from './components/EventDetailModal';
import { EventsHeader } from './components/EventsHeader';
import { EventsRightSidebar } from './components/EventsRightSidebar';
import {
  EventsEmptyState,
  EventsErrorState,
  EventsLoadingSkeleton,
} from './components/EventsStates';
import { FeaturedEventCard } from './components/FeaturedEventCard';
import { HostEventModal } from './components/HostEventModal';
import { EventsContext } from './events-context';
import { EventsProvider } from './EventsContext';
import { useEvents } from './hooks/useEvents';
import type {
  CreateEventInput,
  EventRsvpStatus,
  EventsAdapter,
  WardEvent,
} from './types';

export interface EventsPageProps {
  currentUser?: UserSummary;
  adapter?: EventsAdapter;
}

const DEFAULT_USER: UserSummary = {
  id: 'guest',
  name: 'WardWise Citizen',
  subtitle: 'Nepal Civic Portal',
  isOnline: false,
};

function EventsContent({ currentUser = DEFAULT_USER }: { currentUser?: UserSummary }) {
  const {
    events,
    filteredEvents,
    featuredEvent,
    upcomingEvents,
    selectedEvent,
    provinces,
    isLoading,
    error,
    searchQuery,
    selectedCategory,
    selectedProvince,
    hasActiveFilters,
    setSearchQuery,
    setSelectedCategory,
    setSelectedProvince,
    setSelectedEventId,
    clearFilters,
    reload,
    setRsvp,
    createEvent,
  } = useEvents();

  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleRsvpChange = async (eventItem: WardEvent, nextStatus: EventRsvpStatus) => {
    setActionError(null);
    try {
      await setRsvp(eventItem.id, nextStatus);
      if (nextStatus === 'going') {
        setStatusMessage(`Marked Going to "${eventItem.title}" (session preview).`);
      } else if (nextStatus === 'interested') {
        setStatusMessage(`Marked Interested in "${eventItem.title}" (session preview).`);
      } else {
        setStatusMessage(`Removed RSVP for "${eventItem.title}".`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update RSVP.');
    }
  };

  const handleShare = (eventItem: WardEvent) => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${ROUTES.events}#${eventItem.slug}`
        : `${ROUTES.events}#${eventItem.slug}`;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setStatusMessage(`Event link for "${eventItem.title}" copied to clipboard.`);
  };

  const handleCreateEvent = async (input: CreateEventInput) => {
    setActionError(null);
    const created = await createEvent(input);
    setStatusMessage(`Created "${created.title}" for this session.`);
  };

  return (
    <>
      <EventsHeader
        searchQuery={searchQuery}
        selectedCategory={selectedCategory}
        selectedProvince={selectedProvince}
        provinces={provinces}
        totalCount={events.length}
        filteredCount={filteredEvents.length}
        hasActiveFilters={hasActiveFilters}
        onSearchChange={setSearchQuery}
        onCategoryChange={setSelectedCategory}
        onProvinceChange={setSelectedProvince}
        onClearFilters={clearFilters}
        onOpenHostModal={() => setHostModalOpen(true)}
      />

      {statusMessage ? (
        <Card
          variant="subtle"
          padding="sm"
          role="status"
          className="flex items-center justify-between gap-sm px-md"
        >
          <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            Dismiss
          </button>
        </Card>
      ) : null}

      {actionError ? (
        <Card
          variant="subtle"
          padding="sm"
          role="alert"
          className="flex items-center justify-between gap-sm px-md border-alert/40"
        >
          <span className="font-body text-body-sm text-alert">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-label text-label-md text-alert hover:underline"
          >
            Dismiss
          </button>
        </Card>
      ) : null}

      {isLoading ? (
        <EventsLoadingSkeleton />
      ) : error ? (
        <EventsErrorState message={error} onRetry={() => void reload()} />
      ) : filteredEvents.length === 0 ? (
        <EventsEmptyState
          hasFilters={hasActiveFilters}
          onClearFilters={clearFilters}
          onHostEvent={() => setHostModalOpen(true)}
        />
      ) : (
        <>
          {featuredEvent ? (
            <FeaturedEventCard
              event={featuredEvent}
              onRsvpChange={(target, next) => void handleRsvpChange(target, next)}
              onOpenDetail={(target) => setSelectedEventId(target.id)}
            />
          ) : null}

          {upcomingEvents.length > 0 ? (
            <section
              aria-label="Upcoming events"
              className="grid grid-cols-1 md:grid-cols-2 gap-md"
            >
              {upcomingEvents.map((eventItem) => (
                <EventCard
                  key={eventItem.id}
                  event={eventItem}
                  onRsvpChange={(target, next) => void handleRsvpChange(target, next)}
                  onOpenDetail={(target) => setSelectedEventId(target.id)}
                  onShare={handleShare}
                />
              ))}
            </section>
          ) : null}
        </>
      )}

      <EventDetailModal
        event={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onRsvpChange={(target, next) => void handleRsvpChange(target, next)}
        onShare={handleShare}
      />

      <HostEventModal
        isOpen={hostModalOpen}
        defaultOrganizerName={currentUser.name}
        onClose={() => setHostModalOpen(false)}
        onCreate={handleCreateEvent}
      />
    </>
  );
}

export function EventsPage({ currentUser, adapter }: EventsPageProps) {
  const existingContext = useContext(EventsContext);

  if (existingContext) {
    return <EventsContent currentUser={currentUser} />;
  }

  return (
    <EventsProvider adapter={adapter}>
      <EventsContent currentUser={currentUser} />
    </EventsProvider>
  );
}

export function ConnectedEventsRightSidebar() {
  const { myUpcomingEvents, setSelectedEventId } = useEvents();
  return (
    <EventsRightSidebar
      myUpcomingEvents={myUpcomingEvents}
      onSelectEvent={setSelectedEventId}
    />
  );
}
