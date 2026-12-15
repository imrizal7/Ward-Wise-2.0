import type { NotificationItem, NotificationsAdapter, NotificationsPayload } from '../types';

/**
 * Isolated mock adapter for Notifications until Person 4's backend API is connected.
 * Read/unread updates and alert preferences live in session state only and do not persist.
 */
const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const notificationsMockAdapter: NotificationsAdapter = {
  isMock: true,

  async fetchNotifications(): Promise<NotificationsPayload> {
    return {
      items: INITIAL_NOTIFICATIONS.map((item) => ({ ...item })),
      preferences: {
        pinnedAnnouncements: true,
        repliesAndReactions: true,
        civicAndEventReminders: true,
      },
    };
  },
};
