import { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Card, PostCard, UserAvatar } from '@/components/common';
import type { PostData, PostOverflowAction, UserSummary } from '@/types/common';
import { ExploreContext } from './explore-context';
import { ExploreProvider } from './ExploreContext';
import {
  DiscoverCommunitiesSection,
  DiscoverPeopleSection,
} from './components/DiscoverSections';
import { ExploreHeader } from './components/ExploreHeader';
import { ExploreRightSidebar } from './components/ExploreRightSidebar';
import {
  ExploreEmptyState,
  ExploreErrorState,
  ExploreLoadingSkeleton,
} from './components/ExploreStates';
import { TrendingDiscussionsCard } from './components/TrendingDiscussionsCard';
import { useExplore } from './hooks/useExplore';
import type { ExploreAdapter } from './types';

export interface ExplorePageProps {
  currentUser?: UserSummary;
  adapter?: ExploreAdapter;
}

const DEFAULT_CURRENT_USER: UserSummary = {
  id: 'guest',
  name: 'WardWise Citizen',
  subtitle: 'Nepal Civic Portal',
  isOnline: false,
};

function ExploreContent({
  currentUser = DEFAULT_CURRENT_USER,
}: {
  currentUser?: UserSummary;
}) {
  const navigate = useNavigate();
  const {
    filteredTrending,
    filteredPosts,
    filteredCommunities,
    filteredPeople,
    provinces,
    isLoading,
    error,
    searchQuery,
    selectedCategory,
    selectedProvince,
    hasActiveFilters,
    hasAnyResults,
    setSearchQuery,
    setSelectedCategory,
    setSelectedProvince,
    clearFilters,
    reload,
    toggleCommunityMembership,
    toggleFollowPerson,
    toggleLikePost,
    toggleSavePost,
    incrementSharePost,
    addCommentToPost,
  } = useExplore();

  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [expandedGemini, setExpandedGemini] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleShare = (post: PostData) => {
    incrementSharePost(post.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`).catch(() => {});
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
      <ExploreHeader
        searchQuery={searchQuery}
        selectedCategory={selectedCategory}
        selectedProvince={selectedProvince}
        provinces={provinces}
        hasActiveFilters={hasActiveFilters}
        onSearchChange={setSearchQuery}
        onCategoryChange={setSelectedCategory}
        onProvinceChange={setSelectedProvince}
        onClearFilters={clearFilters}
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

      {isLoading ? (
        <ExploreLoadingSkeleton />
      ) : error ? (
        <ExploreErrorState message={error} onRetry={() => void reload()} />
      ) : !hasAnyResults ? (
        <ExploreEmptyState hasFilters={hasActiveFilters} onClearFilters={clearFilters} />
      ) : (
        <>
          <TrendingDiscussionsCard items={filteredTrending} />

          <DiscoverCommunitiesSection
            communities={filteredCommunities}
            onToggleJoin={(community) => void toggleCommunityMembership(community)}
          />

          <DiscoverPeopleSection
            people={filteredPeople}
            onToggleFollow={toggleFollowPerson}
          />

          {filteredPosts.length > 0 ? (
            <section aria-label="Popular posts" className="flex flex-col gap-md">
              {filteredPosts.map((post) => {
                const commentsOpen = Boolean(expandedComments[post.id]);
                const geminiOpen = Boolean(expandedGemini[post.id]);

                return (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    onLike={(target) => toggleLikePost(target.id)}
                    onSave={(target) => toggleSavePost(target.id)}
                    onShare={handleShare}
                    onCommentClick={(target) =>
                      setExpandedComments((prev) => ({
                        ...prev,
                        [target.id]: !prev[target.id],
                      }))
                    }
                    onCommentSubmit={(target, text) => {
                      addCommentToPost(
                        target.id,
                        currentUser.name,
                        text,
                        currentUser.avatarUrl,
                      );
                      setExpandedComments((prev) => ({ ...prev, [target.id]: true }));
                    }}
                    overflowActions={buildOverflowActions(post)}
                    extraActions={
                      <button
                        type="button"
                        aria-expanded={geminiOpen}
                        onClick={() =>
                          setExpandedGemini((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                        }
                        className="inline-flex items-center gap-xs px-sm py-xs rounded bg-light-primary-container text-light-on-primary-container hover:bg-light-outline dark:bg-dark-primary-container dark:text-dark-on-primary-container dark:hover:opacity-90 transition-colors duration-state-change"
                      >
                        <svg
                          className="w-4 h-4 fill-current shrink-0"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path d="M12 2C12.4 7.3 16.7 11.6 22 12C16.7 12.4 12.4 16.7 12 22C11.6 16.7 7.3 12.4 2 12C7.3 11.6 11.6 7.3 12 2Z" />
                        </svg>
                        <span className="font-label text-label-md">Gemini</span>
                      </button>
                    }
                    commentsSection={
                      commentsOpen || geminiOpen ? (
                        <div className="flex flex-col gap-xs">
                          {geminiOpen ? (
                            <div className="rounded p-sm bg-light-primary-container/60 dark:bg-dark-primary-container/60 border border-light-outline dark:border-dark-outline flex flex-col gap-xs">
                              <div className="flex items-center justify-between gap-sm">
                                <span className="font-label text-label-xs uppercase tracking-wider text-light-on-primary-container dark:text-dark-on-primary-container">
                                  Gemini Context Preview
                                </span>
                                <button
                                  type="button"
                                  onClick={() => navigate(`${ROUTES.geminiInsights}/${post.id}`)}
                                  className="font-label text-label-xs text-light-primary dark:text-dark-primary hover:underline"
                                >
                                  Open Insights &gt;
                                </button>
                              </div>
                              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                                {post.geminiSummary ??
                                  'AI summary is available once connected to the Gemini Insights backend.'}
                              </p>
                            </div>
                          ) : null}

                          {commentsOpen ? (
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
                          ) : null}
                        </div>
                      ) : undefined
                    }
                  />
                );
              })}
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

export function ExplorePage({ currentUser, adapter }: ExplorePageProps) {
  const existingContext = useContext(ExploreContext);

  if (existingContext) {
    return <ExploreContent currentUser={currentUser} />;
  }

  return (
    <ExploreProvider adapter={adapter}>
      <ExploreContent currentUser={currentUser} />
    </ExploreProvider>
  );
}

export function ConnectedExploreRightSidebar() {
  const {
    provinces,
    selectedProvince,
    communities,
    people,
    setSelectedProvince,
    toggleCommunityMembership,
    toggleFollowPerson,
  } = useExplore();

  return (
    <ExploreRightSidebar
      provinces={provinces}
      selectedProvince={selectedProvince}
      communities={communities}
      people={people}
      onSelectProvince={setSelectedProvince}
      onToggleJoinCommunity={(community) => void toggleCommunityMembership(community)}
      onToggleFollowPerson={toggleFollowPerson}
    />
  );
}
