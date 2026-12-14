import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import {
  EventsContext,
  type EventCategoryFilter,
  type EventsContextValue,
} from './events-context';
import { eventsMockAdapter } from './services/eventsMockAdapter';
import type {
  CreateEventInput,
  EventCategory,
  EventRsvpStatus,
  EventsAdapter,
  WardEvent,
} from './types';

export interface EventsProviderProps {
  children: ReactNode;
  adapter?: EventsAdapter;
}

interface BackendEventResponse {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  location: string;
  municipality: string;
  category?: string;
  going_count?: number;
  interested_count?: number;
  cover_image_url?: string;
  user_rsvp_status?: string | null;
}

export function EventsProvider({
  children,
  adapter = eventsMockAdapter,
}: EventsProviderProps) {
  const [events, setEvents] = useState<WardEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<EventCategoryFilter>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const useLiveApi = adapter === eventsMockAdapter && Boolean(getStoredAccessToken());

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useLiveApi) {
        const data = await apiClient.get<BackendEventResponse[]>('/events');
        const mapped: WardEvent[] = (data || []).map((e) => {
          const d = new Date(e.starts_at);
          return {
            id: e.id,
            slug: e.id,
            title: e.title,
            description: e.description,
            coverImageUrl: e.cover_image_url || '',
            category: (e.category?.toLowerCase() || 'civic') as EventCategory,
            dateIso: e.starts_at.slice(0, 10),
            day: String(d.getDate()),
            month: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
            startTime: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            endTime: new Date(e.ends_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            venue: e.location,
            locationLabel: `${e.location}, ${e.municipality}`,
            province: 'Bagmati Province',
            organizerName: 'Ward Community Organizer',
            goingCount: e.going_count || 0,
            interestedCount: e.interested_count || 0,
            rsvpStatus: e.user_rsvp_status === 'GOING' ? 'going' : e.user_rsvp_status === 'INTERESTED' ? 'interested' : 'none',
          };
        });
        setEvents(mapped);
      } else {
        const data = await adapter.fetchEvents();
        setEvents(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load events.');
    } finally {
      setIsLoading(false);
    }
  }, [adapter, useLiveApi]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    events.forEach((eventItem) => {
      if (eventItem.province) set.add(eventItem.province);
    });
    return Array.from(set).sort();
  }, [events]);

  const filteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return events.filter((eventItem) => {
      if (selectedCategory !== 'all' && eventItem.category !== selectedCategory) {
        return false;
      }
      if (selectedProvince !== 'all' && eventItem.province !== selectedProvince) {
        return false;
      }
      if (!query) return true;

      return [
        eventItem.title,
        eventItem.description,
        eventItem.venue,
        eventItem.locationLabel,
        eventItem.province,
        eventItem.organizerName,
        eventItem.community?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [events, searchQuery, selectedCategory, selectedProvince]);

  const featuredEvent = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    return filteredEvents.find((item) => item.isFeatured) ?? null;
  }, [filteredEvents]);

  const upcomingEvents = useMemo(() => {
    if (!featuredEvent) return filteredEvents;
    return filteredEvents.filter((item) => item.id !== featuredEvent.id);
  }, [filteredEvents, featuredEvent]);

  const myUpcomingEvents = useMemo(
    () =>
      events.filter(
        (item) => item.rsvpStatus === 'going' || item.rsvpStatus === 'interested',
      ),
    [events],
  );

  const selectedEvent = useMemo(
    () => events.find((item) => item.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedProvince !== 'all';

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedProvince('all');
  }, []);

  const setRsvp = useCallback(
    async (eventId: string, nextStatus: EventRsvpStatus) => {
      const updated = await adapter.updateRsvp(eventId, nextStatus);
      setEvents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
    [adapter],
  );

  const createEvent = useCallback(
    async (input: CreateEventInput): Promise<WardEvent> => {
      const created = await adapter.createEvent(input);
      setEvents((prev) => [created, ...prev]);
      return created;
    },
    [adapter],
  );

  const value = useMemo<EventsContextValue>(
    () => ({
      events,
      filteredEvents,
      featuredEvent,
      upcomingEvents,
      myUpcomingEvents,
      provinces,
      selectedEventId,
      selectedEvent,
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
    }),
    [
      events,
      filteredEvents,
      featuredEvent,
      upcomingEvents,
      myUpcomingEvents,
      provinces,
      selectedEventId,
      selectedEvent,
      isLoading,
      error,
      searchQuery,
      selectedCategory,
      selectedProvince,
      hasActiveFilters,
      clearFilters,
      reload,
      setRsvp,
      createEvent,
    ],
  );

  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
}
