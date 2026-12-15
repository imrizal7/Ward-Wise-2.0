import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { NotificationsContext, type NotificationsContextValue } from './notifications-context';
import { notificationsMockAdapter } from './services/notificationsMockAdapter';
import type {
  NotificationFilter,
  NotificationItem,
  NotificationPreferences,
  NotificationsAdapter,
} from './types';

export interface NotificationsProviderProps {
  children: ReactNode;
  adapter?: NotificationsAdapter;
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  pinnedAnnouncements: true,
  repliesAndReactions: true,
  civicAndEventReminders: true,
};

export function NotificationsProvider({
  children,
  adapter = notificationsMockAdapter,
}: NotificationsProviderProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const useLiveApi = import.meta.env.MODE !== 'test' && adapter === notificationsMockAdapter;

  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (useLiveApi) {
        if (!getStoredAccessToken()) {
          setItems([]);
          setPreferences(DEFAULT_PREFERENCES);
          return;
        }
        const rawItems = await apiClient.get<
          Array<{
            id: string;
            type: string;
            target_type: string;
            target_id: string;
            payload: Record<string, unknown>;
            read_at: string | null;
            created_at: string;
          }>
        >('/notifications');
        const mapped: NotificationItem[] = rawItems.map((n) => ({
          id: n.id,
          category:
            n.target_type === 'grievance'
              ? 'grievance'
              : n.type === 'government_notice'
                ? 'announcement'
                : n.type === 'event_reminder'
                  ? 'event'
                  : 'comment',
          group: n.read_at ? 'earlier' : 'new',
          actorName: String(n.payload?.actor_name ?? 'WardWise System'),
          messageMiddle: String(
            n.payload?.message ?? n.payload?.title ?? `Update on ${n.target_type}`,
          ),
          createdAtLabel: new Date(n.created_at).toLocaleString(),
          isRead: Boolean(n.read_at),
          targetTo:
            n.target_type === 'government_notice'
              ? `/notices/${n.target_id}`
              : n.target_type === 'grievance'
                ? '/hello-sarkar'
                : '/',
        }));
        setItems(mapped);
        try {
          const prefs = await apiClient.get<{
            government_notices: boolean;
            community_updates: boolean;
            event_reminders: boolean;
          }>('/notifications/preferences');
          setPreferences({
            pinnedAnnouncements: prefs.government_notices,
            repliesAndReactions: prefs.community_updates,
            civicAndEventReminders: prefs.event_reminders,
          });
        } catch {
          // keep default preferences if not initialized
        }
      } else {
        const payload = await adapter.fetchNotifications();
        setItems(payload.items);
        setPreferences(payload.preferences);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setIsLoading(false);
    }
  }, [adapter, useLiveApi]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const markAsRead = useCallback(
    (notificationId: string) => {
      setItems((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, isRead: true } : item)),
      );
      if (useLiveApi) {
        void apiClient.post(`/notifications/${notificationId}/read`).catch(() => {});
      }
    },
    [useLiveApi],
  );

  const markAllAsRead = useCallback(() => {
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    if (useLiveApi) {
      void apiClient.post('/notifications/read-all').catch(() => {});
    }
  }, [useLiveApi]);

  const togglePreference = useCallback((key: keyof NotificationPreferences) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.isRead).length,
    [items],
  );

  const value = useMemo<NotificationsContextValue>(
    () => ({
      items,
      preferences,
      activeFilter,
      unreadCount,
      isLoading,
      error,
      setActiveFilter,
      reload: loadNotifications,
      markAsRead,
      markAllAsRead,
      togglePreference,
    }),
    [
      items,
      preferences,
      activeFilter,
      unreadCount,
      isLoading,
      error,
      loadNotifications,
      markAsRead,
      markAllAsRead,
      togglePreference,
    ],
  );

  return (
    <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
  );
}
