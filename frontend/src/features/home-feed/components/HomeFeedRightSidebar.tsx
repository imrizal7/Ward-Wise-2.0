import { Link } from 'react-router-dom';
import { Button, Card, UserAvatar } from '@/components/common';
import { ROUTES } from '@/app/routes';
import type {
  SuggestedCommunityItem,
  SuggestedPersonItem,
  UpcomingEventItem,
} from '../types';

export interface HomeFeedRightSidebarProps {
  events: UpcomingEventItem[];
  suggestedCommunities: SuggestedCommunityItem[];
  suggestedPeople: SuggestedPersonItem[];
  onToggleJoinCommunity: (communityId: string) => void;
  onToggleFollowPerson: (personId: string) => void;
  onDismissPerson: (personId: string) => void;
}

export function HomeFeedRightSidebar({
  events,
  suggestedCommunities,
  suggestedPeople,
  onToggleJoinCommunity,
  onToggleFollowPerson,
  onDismissPerson,
}: HomeFeedRightSidebarProps) {
  return (
    <>
      {/* Next Events */}
      <Card as="section" aria-label="Next Events" variant="elevated" padding="md">
        <div className="flex items-center justify-between mb-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Next events
          </h2>
          <Link
            to={ROUTES.events}
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            Show all &gt;
          </Link>
        </div>

        {events.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No upcoming events scheduled.
          </p>
        ) : (
          <ul className="flex flex-col gap-xs">
            {events.map((eventItem) => (
              <li key={eventItem.id}>
                <Link
                  to={eventItem.to}
                  className="flex items-start gap-sm p-xs rounded hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover transition-colors duration-state-change"
                >
                  <div className="w-10 h-10 rounded bg-light-surface-hover dark:bg-dark-surface-hover border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface flex flex-col items-center justify-center shrink-0">
                    <span className="font-body text-body-md-strong leading-none tabular-nums">
                      {eventItem.day}
                    </span>
                    <span className="font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase leading-none">
                      {eventItem.month}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {eventItem.timeAndPlace}
                    </p>
                    <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                      {eventItem.title}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Suggested Communities */}
      <Card as="section" aria-label="Suggested Communities" variant="elevated" padding="md">
        <div className="flex items-center justify-between mb-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Suggested communities
          </h2>
          <Link
            to={ROUTES.communities}
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            See all &gt;
          </Link>
        </div>

        {suggestedCommunities.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No suggested communities yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {suggestedCommunities.map((community) => (
              <li key={community.id} className="flex items-center justify-between gap-sm">
                <Link to={community.to} className="flex items-center gap-sm min-w-0">
                  <UserAvatar
                    name={community.name}
                    src={community.avatarUrl}
                    size="md"
                    shape="rounded"
                  />
                  <div className="min-w-0">
                    <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                      {community.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {community.meta}
                    </p>
                  </div>
                </Link>

                <Button
                  type="button"
                  variant={community.isJoined ? 'secondary' : 'subtle'}
                  size="sm"
                  onClick={() => onToggleJoinCommunity(community.id)}
                  className="shrink-0 px-md"
                >
                  {community.isJoined ? 'Joined' : 'Join'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* People You May Know */}
      {suggestedPeople.length > 0 ? (
        <Card as="section" aria-label="People you may know" variant="elevated" padding="md">
          <div className="flex items-center justify-between mb-sm">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              People you may know
            </h2>
            <Link
              to={ROUTES.explore}
              className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
            >
              See all &gt;
            </Link>
          </div>

          <div className="flex flex-col gap-md">
            {suggestedPeople.map((person) => (
              <div key={person.id} className="flex items-start gap-sm">
                <UserAvatar name={person.name} src={person.avatarUrl} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                    {person.name}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-sm">
                    {person.meta}
                  </p>
                  <div className="grid grid-cols-2 gap-sm">
                    <Button
                      type="button"
                      variant={person.isFollowing ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => onToggleFollowPerson(person.id)}
                    >
                      {person.isFollowing ? 'Following' : 'Follow'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onDismissPerson(person.id)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
