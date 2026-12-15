import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/ThemeProvider';
import { TOP_NAV_ITEMS } from '@/app/navigation';
import { AppLayout } from '@/components/layout';
import {
  ConnectedNotificationsRightSidebar,
  NotificationsPage,
  NotificationsProvider,
  notificationsMockAdapter,
  type NotificationItem,
  type NotificationsAdapter,
} from '@/features/notifications';
import type { UserSummary } from '@/types/common';

const TEST_USER: UserSummary = {
  id: 'user-sita',
  name: 'Sita Gurung',
  subtitle: 'Nepal Community Member',
  isOnline: true,
};

const TEST_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'test-notif-1',
    group: 'new',
    category: 'reaction',
    actorName: 'Test Citizen',
    actorLabel: 'Test Citizen',
    messageMiddle: ' liked your update ',
    contextLabel: 'Dhulikhel heritage walk',
    createdAtLabel: '10m ago',
    isRead: false,
    targetTo: '/events',
  },
  {
    id: 'test-notif-2',
    group: 'earlier',
    category: 'comment',
    actorName: 'Ward Member',
    actorLabel: 'Ward Member',
    messageMiddle: ' commented on your report ',
    contextLabel: 'Streetlight maintenance',
    createdAtLabel: '1h ago',
    isRead: false,
    targetTo: '/communities',
  },
];

function createTestNotificationsAdapter(items: NotificationItem[] = TEST_NOTIFICATIONS): NotificationsAdapter {
  return {
    isMock: true,
    async fetchNotifications() {
      return {
        items: items.map((item) => ({ ...item })),
        preferences: {
          pinnedAnnouncements: true,
          repliesAndReactions: true,
          civicAndEventReminders: true,
        },
      };
    },
  };
}

function renderNotificationsRoute(adapter: NotificationsAdapter = notificationsMockAdapter) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/notifications']}>
        <NotificationsProvider adapter={adapter}>
          <AppLayout
            topNavItems={TOP_NAV_ITEMS}
            currentUser={TEST_USER}
            rightSidebar={<ConnectedNotificationsRightSidebar />}
          >
            <Routes>
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/events" element={<div>Events Target Page</div>} />
              <Route path="/communities" element={<div>Communities Target Page</div>} />
            </Routes>
          </AppLayout>
        </NotificationsProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Notifications Feature (Phase 4)', () => {
  it('renders clean empty state with zeroed unread filter when no notifications exist', async () => {
    renderNotificationsRoute(notificationsMockAdapter);

    expect(screen.getByLabelText('Loading notifications')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('No notifications yet')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('renders New and Earlier groups, unread states, and Activity Summary with test notifications', async () => {
    renderNotificationsRoute(createTestNotificationsAdapter());

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'New' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Earlier' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Unread (2)' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Unread')).toHaveLength(2);
  });

  it('marks an individual notification as read and updates unread count', async () => {
    renderNotificationsRoute(createTestNotificationsAdapter());
    await screen.findByRole('heading', { name: 'Notifications' });

    const markSingleBtn = screen.getByRole('button', {
      name: /mark notification from test citizen as read/i,
    });
    fireEvent.click(markSingleBtn);

    expect(screen.getByRole('tab', { name: 'Unread (1)' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Unread')).toHaveLength(1);
  });

  it('marks all notifications as read, shows empty state on Unread filter, and resets filter', async () => {
    renderNotificationsRoute(createTestNotificationsAdapter());
    await screen.findByRole('heading', { name: 'Notifications' });

    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Unread')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Unread (0)' }));
    expect(screen.getByText('No notifications in this filter')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all notifications' }));
    expect(screen.getByRole('heading', { name: 'New' })).toBeInTheDocument();
  });

  it('navigates to target page when clicking a notification and toggles preferences & dark theme', async () => {
    document.documentElement.classList.remove('dark');
    renderNotificationsRoute(createTestNotificationsAdapter());
    await screen.findByRole('heading', { name: 'Notifications' });

    // Toggle an alert preference checkbox
    const pinnedCheckbox = screen.getByLabelText('Pinned announcements') as HTMLInputElement;
    expect(pinnedCheckbox.checked).toBe(true);
    fireEvent.click(pinnedCheckbox);
    expect(pinnedCheckbox.checked).toBe(false);

    // Toggle dark theme
    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Navigate via notification link
    fireEvent.click(screen.getByRole('link', { name: /dhulikhel heritage walk/i }));
    expect(screen.getByText('Events Target Page')).toBeInTheDocument();
  });

  it('shows error state and recovers on retry', async () => {
    const fetchNotifications = vi
      .fn()
      .mockRejectedValueOnce(new Error('Notification stream offline'))
      .mockImplementationOnce(() => createTestNotificationsAdapter().fetchNotifications());

    renderNotificationsRoute({ isMock: true, fetchNotifications });

    expect(await screen.findByRole('alert')).toHaveTextContent('Notification stream offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New' })).toBeInTheDocument();
    });
  });
});
