import { Link } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Button, Card, UserAvatar } from '@/components/common';
import type { Community } from '@/features/communities';
import { cn } from '@/lib/cn';
import type { ExplorePerson } from '../types';

export interface ExploreRightSidebarProps {
  provinces: string[];
  selectedProvince: string;
  communities: Community[];
  people: ExplorePerson[];
  onSelectProvince: (province: string) => void;
  onToggleJoinCommunity: (community: Community) => void;
  onToggleFollowPerson: (personId: string) => void;
}

export function ExploreRightSidebar({
  provinces,
  selectedProvince,
  communities,
  people,
  onSelectProvince,
  onToggleJoinCommunity,
  onToggleFollowPerson,
}: ExploreRightSidebarProps) {
  return (
    <>
      {/* Browse by Province */}
      <Card as="section" aria-label="Browse by location" variant="elevated" padding="md">
        <div className="flex items-center justify-between mb-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Browse by province
          </h2>
          <button
            type="button"
            onClick={() => onSelectProvince('all')}
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            All Nepal
          </button>
        </div>

        <div className="flex flex-wrap gap-xs">
          {provinces.map((province) => {
            const isSelected = selectedProvince === province;
            return (
              <button
                key={province}
                type="button"
                onClick={() => onSelectProvince(isSelected ? 'all' : province)}
                className={cn(
                  'px-sm py-xs rounded font-label text-label-md transition-colors duration-state-change',
                  isSelected
                    ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                    : 'bg-light-surface-hover dark:bg-dark-surface-hover border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface hover:bg-light-outline dark:hover:bg-dark-outline',
                )}
              >
                {province.replace(' Province', '')}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Suggested Communities */}
      <Card as="section" aria-label="Suggested communities" variant="elevated" padding="md">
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

        {communities.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No suggested communities yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {communities.slice(0, 3).map((community) => {
              const isJoined = community.membershipStatus === 'joined';
              const isPending = community.membershipStatus === 'request_pending';
              return (
                <li key={community.id} className="flex items-center justify-between gap-sm">
                  <Link
                    to={`${ROUTES.communities}/${community.slug}`}
                    className="flex items-center gap-sm min-w-0"
                  >
                    <UserAvatar
                      name={community.name}
                      src={community.coverImageUrl}
                      size="md"
                      shape="rounded"
                    />
                    <div className="min-w-0">
                      <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                        {community.name}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {community.province.replace(' Province', '')} ·{' '}
                        {(community.memberCount / 1000).toFixed(1).replace(/\.0$/, '')}k
                      </p>
                    </div>
                  </Link>

                  <Button
                    type="button"
                    variant={isJoined ? 'secondary' : 'subtle'}
                    size="sm"
                    onClick={() => onToggleJoinCommunity(community)}
                    className="shrink-0 px-md"
                  >
                    {isJoined ? 'Joined' : isPending ? 'Pending' : 'Join'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Suggested People */}
      <Card as="section" aria-label="Suggested people" variant="elevated" padding="md">
        <div className="flex items-center justify-between mb-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Suggested people
          </h2>
        </div>

        {people.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No suggested people yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {people.slice(0, 3).map((person) => (
              <li key={person.id} className="flex items-center justify-between gap-sm">
                <Link to={person.profileTo} className="flex items-center gap-sm min-w-0">
                  <UserAvatar
                    name={person.name}
                    src={person.avatarUrl}
                    size="md"
                    online={person.isOnline}
                  />
                  <div className="min-w-0">
                    <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                      {person.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {person.roleLabel} · {person.locationLabel}
                    </p>
                  </div>
                </Link>

                <Button
                  type="button"
                  variant={person.isFollowing ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => onToggleFollowPerson(person.id)}
                  className="shrink-0 px-md"
                >
                  {person.isFollowing ? 'Following' : 'Follow'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
