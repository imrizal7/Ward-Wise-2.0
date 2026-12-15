import { useContext, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Card, PostCard, UserAvatar } from '@/components/common';
import type { PostData, PostOverflowAction, UserSummary } from '@/types/common';
import { CommunitiesContext } from './communities-context';
import { CommunitiesProvider } from './CommunitiesContext';
import { CommunityDetailHeader } from './components/CommunityDetailHeader';
import { CommunityDetailRightSidebar } from './components/CommunityDetailRightSidebar';
import {
  CommunityAnnouncementsTab,
  CommunityEventsTab,
  CommunityMembersTab,
} from './components/CommunityDetailSections';
import {
  CommunityDetailErrorState,
  CommunityDetailLoadingSkeleton,
  CommunityNotFoundState,
  CommunitySectionEmptyState,
} from './components/CommunityDetailStates';
import { useCommunities } from './hooks/useCommunities';
import type { CommunitiesAdapter, CommunityDetailTab } from './types';

export interface CommunityDetailPageProps {
  currentUser?: UserSummary;
  slug?: string;
  adapter?: CommunitiesAdapter;
}

const DEFAULT_CURRENT_USER: UserSummary = {
  id: 'guest',
  name: 'WardWise Citizen',
  subtitle: 'Nepal Civic Portal',
  isOnline: false,
};

function CommunityDetailContent({
  currentUser = DEFAULT_CURRENT_USER,
  slugOverride,
}: {
  currentUser?: UserSummary;
  slugOverride?: string;
}) {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const resolvedSlug = slugOverride ?? routeSlug ?? '';

  const {
    detail,
    isDetailLoading,
    detailError,
    detailNotFound,
    loadCommunityBySlug,
    toggleMembership,
    toggleDetailPostLike,
    toggleDetailPostSave,
    incrementDetailPostShare,
    addDetailPostComment,
  } = useCommunities();

  const [activeTab, setActiveTab] = useState<CommunityDetailTab>('feed');
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [isUpdatingMembership, setIsUpdatingMembership] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('feed');
    setExpandedComments({});
    setStatusMessage(null);
    setActionError(null);
    void loadCommunityBySlug(resolvedSlug);
  }, [resolvedSlug, loadCommunityBySlug]);

  if (isDetailLoading) {
    return <CommunityDetailLoadingSkeleton />;
  }

  if (detailError) {
    return (
      <CommunityDetailErrorState
        message={detailError}
        onRetry={() => void loadCommunityBySlug(resolvedSlug)}
      />
    );
  }

  if (detailNotFound || !detail) {
    return <CommunityNotFoundState slug={resolvedSlug} />;
  }

  const { community, posts, announcements, members, events } = detail;
  const pinnedAnnouncement =
    announcements.find((item) => item.isPinned) ?? community.pinnedAnnouncement;

  const handleToggleMembership = async () => {
    setIsUpdatingMembership(true);
    setActionError(null);
    try {
      await toggleMembership(community);
      if (community.membershipStatus === 'joined') {
        setStatusMessage(`Left ${community.name} (session preview).`);
      } else if (community.membershipStatus === 'request_pending') {
        setStatusMessage(`Cancelled join request for ${community.name}.`);
      } else if (community.accessType === 'public') {
        setStatusMessage(`Joined ${community.name} (session preview).`);
      } else {
        setStatusMessage(`Join request sent to ${community.name} (session preview).`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update membership.');
    } finally {
      setIsUpdatingMembership(false);
    }
  };

  const handleShare = (post: PostData) => {
    incrementDetailPostShare(post.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(`${window.location.origin}${ROUTES.communities}/${community.slug}#${post.id}`)
        .catch(() => {});
    }
    setStatusMessage(`Shared "${post.author.name}"'s post (session preview).`);
  };

  const buildOverflowActions = (post: PostData): PostOverflowAction[] => [
    {
      id: 'copy-link',
      label: 'Copy Link',
      icon: 'link',
      onSelect: () => setStatusMessage(`Copied link to "${post.author.name}"'s post.`),
    },
    {
      id: 'hello-sarkar',
      label: 'Submit to Hello Sarkar',
      icon: 'account_balance',
      tone: 'primary',
      onSelect: () => navigate(ROUTES.helloSarkar),
    },
  ];

  return (
    <>
      <CommunityDetailHeader
        community={community}
        activeTab={activeTab}
        announcementsCount={announcements.length}
        membersCount={members.length}
        eventsCount={events.length}
        isUpdatingMembership={isUpdatingMembership}
        onTabChange={setActiveTab}
        onToggleMembership={() => void handleToggleMembership()}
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

      {activeTab === 'feed' ? (
        <div className="flex flex-col gap-md">
          {pinnedAnnouncement ? (
            <Card
              as="article"
              variant="elevated"
              padding="lg"
              aria-label="Pinned community announcement"
              className="flex flex-col gap-xs"
            >
              <div className="flex items-center justify-between gap-sm">
                <div className="flex items-center gap-xs text-light-primary dark:text-dark-primary">
                  <span
                    className="material-symbols-outlined material-icon-filled text-[16px]"
                    aria-hidden="true"
                  >
                    push_pin
                  </span>
                  <span className="font-label text-label-xs uppercase tracking-wider">
                    Pinned Community Announcement
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {pinnedAnnouncement.postedAtLabel}
                </span>
              </div>
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {pinnedAnnouncement.title}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {pinnedAnnouncement.body}
              </p>
            </Card>
          ) : null}

          {posts.length > 0 ? (
            posts.map((post) => {
              const commentsOpen = Boolean(expandedComments[post.id]);
              return (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  onLike={(target) => toggleDetailPostLike(target.id)}
                  onSave={(target) => toggleDetailPostSave(target.id)}
                  onShare={handleShare}
                  onCommentClick={(target) =>
                    setExpandedComments((prev) => ({
                      ...prev,
                      [target.id]: !prev[target.id],
                    }))
                  }
                  onCommentSubmit={(target, text) => {
                    addDetailPostComment(
                      target.id,
                      currentUser.name,
                      text,
                      currentUser.avatarUrl,
                    );
                    setExpandedComments((prev) => ({ ...prev, [target.id]: true }));
                  }}
                  overflowActions={buildOverflowActions(post)}
                  commentsSection={
                    commentsOpen ? (
                      post.comments.length > 0 ? (
                        <ul className="flex flex-col gap-xs" aria-label="Post comments">
                          {post.comments.map((comment) => (
                            <li
                              key={comment.id}
                              className="flex items-start gap-sm rounded p-xs bg-light-surface-hover/60 dark:bg-dark-surface-hover/60"
                            >
                              <UserAvatar
                                name={comment.authorName}
                                src={comment.authorAvatarUrl}
                                size="xs"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-xs">
                                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                                    {comment.authorName}
                                  </span>
                                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {comment.createdAtLabel}
                                  </span>
                                </div>
                                <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                                  {comment.text}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          No comments yet. Be the first to reply.
                        </p>
                      )
                    ) : undefined
                  }
                />
              );
            })
          ) : (
            <CommunitySectionEmptyState
              icon="forum"
              title="No posts in this community yet"
              description={`No member updates have been shared in ${community.name} yet.`}
              actionLabel="Back to Communities"
              actionTo={ROUTES.communities}
            />
          )}
        </div>
      ) : null}

      {activeTab === 'announcements' ? (
        <CommunityAnnouncementsTab
          announcements={announcements}
          communityName={community.name}
        />
      ) : null}

      {activeTab === 'members' ? (
        <CommunityMembersTab members={members} communityName={community.name} />
      ) : null}

      {activeTab === 'events' ? (
        <CommunityEventsTab events={events} communityName={community.name} />
      ) : null}
    </>
  );
}

export function CommunityDetailPage({
  currentUser,
  slug,
  adapter,
}: CommunityDetailPageProps) {
  const existingContext = useContext(CommunitiesContext);

  if (existingContext) {
    return <CommunityDetailContent currentUser={currentUser} slugOverride={slug} />;
  }

  return (
    <CommunitiesProvider adapter={adapter}>
      <CommunityDetailContent currentUser={currentUser} slugOverride={slug} />
    </CommunitiesProvider>
  );
}

export function ConnectedCommunityDetailRightSidebar() {
  const { detail } = useCommunities();
  return <CommunityDetailRightSidebar detail={detail} />;
}
