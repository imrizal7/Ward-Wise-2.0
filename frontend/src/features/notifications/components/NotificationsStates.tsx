import { Link } from 'react-router-dom';
import { Button, Card } from '@/components/common';
import { ROUTES } from '@/app/routes';

export function NotificationsLoadingSkeleton() {
  return (
    <div aria-label="Loading notifications" aria-busy="true" className="flex flex-col gap-md">
      <Card padding="lg" className="flex flex-col gap-sm animate-pulse">
        <div className="h-5 w-24 rounded bg-light-surface-hover dark:bg-dark-surface-hover" />
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="flex items-center gap-md py-xs">
            <div className="w-11 h-11 rounded-full bg-light-surface-hover dark:bg-dark-surface-hover shrink-0" />
            <div className="flex-1 flex flex-col gap-xs">
              <div className="h-4 w-3/4 rounded bg-light-surface-hover dark:bg-dark-surface-hover" />
              <div className="h-3 w-20 rounded bg-light-surface-hover dark:bg-dark-surface-hover" />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export interface NotificationsErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function NotificationsErrorState({ message, onRetry }: NotificationsErrorStateProps) {
  return (
    <Card as="section" role="alert" padding="lg" className="flex flex-col items-start gap-sm">
      <div className="flex items-center gap-sm text-alert">
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          error_outline
        </span>
        <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
          Unable to load notifications
        </h2>
      </div>
      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {message}
      </p>
      <Button variant="primary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </Card>
  );
}

export interface NotificationsEmptyStateProps {
  hasFilter: boolean;
  onResetFilter: () => void;
}

export function NotificationsEmptyState({
  hasFilter,
  onResetFilter,
}: NotificationsEmptyStateProps) {
  return (
    <Card as="section" padding="lg" className="flex flex-col items-start gap-sm">
      <div className="flex items-center gap-sm">
        <span
          className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary"
          aria-hidden="true"
        >
          notifications_none
        </span>
        <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
          {hasFilter ? 'No notifications in this filter' : 'No notifications yet'}
        </h2>
      </div>
      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {hasFilter
          ? 'Switch back to All to review recent and earlier activity.'
          : 'You have no notifications right now. New community replies, reactions, announcements, and civic alerts will appear here.'}
      </p>
      {hasFilter ? (
        <Button variant="secondary" size="sm" onClick={onResetFilter}>
          Show all notifications
        </Button>
      ) : (
        <Link
          to={ROUTES.home}
          className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
        >
          Back to Home Feed &gt;
        </Link>
      )}
    </Card>
  );
}
