import { Card } from '@/components/common';
import { cn } from '@/lib/cn';
import type { NotificationFilter } from '../types';

export interface NotificationsHeaderProps {
  activeFilter: NotificationFilter;
  unreadCount: number;
  onFilterChange: (filter: NotificationFilter) => void;
  onMarkAllRead: () => void;
}

export function NotificationsHeader({
  activeFilter,
  unreadCount,
  onFilterChange,
  onMarkAllRead,
}: NotificationsHeaderProps) {
  const filters: Array<{ id: NotificationFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'unread', label: `Unread (${unreadCount})` },
    { id: 'communities', label: 'Communities' },
    { id: 'civic-events', label: 'Civic & Events' },
  ];

  return (
    <Card as="section" padding="lg" className="flex flex-col gap-md">
      <div className="flex items-center justify-between gap-md">
        <div>
          <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Notifications
          </h1>
        </div>

        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="text-light-primary dark:text-dark-primary font-label text-label-md hover:underline disabled:opacity-50 disabled:no-underline"
        >
          Mark all as read
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-xs" role="tablist" aria-label="Notification filters">
        {filters.map((filter) => {
          const isActive = activeFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onFilterChange(filter.id)}
              className={cn(
                'px-md py-xs rounded-full font-label text-label-md transition-colors duration-state-change',
                isActive
                  ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                  : 'bg-light-surface-hover border border-light-outline text-light-on-surface hover:bg-light-outline dark:bg-dark-surface-hover dark:border-dark-outline dark:text-dark-on-surface dark:hover:bg-dark-outline',
              )}
            >
              {filter.label}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
