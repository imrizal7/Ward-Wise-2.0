import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Card, PostCard, UserAvatar } from '@/components/common';
import type { PostData, PostOverflowAction, UserSummary } from '@/types/common';
import { useHomeFeed } from './hooks/useHomeFeed';
import { FeedHeader } from './components/FeedHeader';
import { FeedEmptyState, FeedErrorState, FeedLoadingSkeleton } from './components/FeedStates';
import { HomeFeedRightSidebar } from './components/HomeFeedRightSidebar';
import { PostComposer } from './components/PostComposer';
import type { FeedTab } from './types';

export interface HomeFeedPageProps {
  currentUser?: UserSummary;
  initialTab?: FeedTab;
}

export function HomeFeedPage({ currentUser, initialTab }: HomeFeedPageProps) {
  const navigate = useNavigate();
  const {
    posts,
    isLoading,
    error,
    activeTab,
    searchQuery,
    setActiveTab,
    setSearchQuery,
    reload,
    createPost,
    toggleLike,
    toggleSave,
    incrementShare,
    addComment,
  } = useHomeFeed();

  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [expandedGemini, setExpandedGemini] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, setActiveTab]);

  const filteredPosts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (activeTab === 'following' && !post.isFollowingAuthor) {
        return false;
      }
      if (activeTab === 'government-notices') {
        const isNotice =
          post.sourceType === 'government_notice' ||
          post.type === 'notice' ||
          Boolean(post.media?.categoryLabel?.toLowerCase().includes('notice')) ||
          Boolean(post.media?.categoryLabel?.toLowerCase().includes('government')) ||
          post.content.toLowerCase().includes('government notice') ||
          post.author.name.toLowerCase().includes('notice') ||
          post.author.name.toLowerCase().includes('office') ||
          post.author.name.toLowerCase().includes('official');
        if (!isNotice) return false;
      }
      if (!query) return true;
      const haystack = [
        post.content,
        post.author.name,
        post.community?.name,
        post.locationLabel,
        post.media?.headline,
        post.media?.summary,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [posts, activeTab, searchQuery]);

  const handleToggleComments = (post: PostData) => {
    setExpandedComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }));
  };

  const handleShare = (post: PostData) => {
    incrementShare(post.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`).catch(() => {});
    }
    setStatusMessage(`Shared "${post.author.name}"'s post (session preview).`);
  };

  const handleCopyLink = (post: PostData) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`).catch(() => {});
    }
    setStatusMessage('Post link copied to clipboard.');
  };

  const buildOverflowActions = (post: PostData): PostOverflowAction[] => [
    {
      id: 'copy-link',
      label: 'Copy Link',
      icon: 'link',
      onSelect: handleCopyLink,
    },
    {
      id: 'report',
      label: 'Report Post',
      icon: 'flag',
      onSelect: () => setStatusMessage(`Reported "${post.author.name}"'s post for review.`),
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
      <FeedHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {currentUser ? (
        <PostComposer
          currentUser={currentUser}
          onCreatePost={(input) => {
            createPost(input, currentUser.name, currentUser.avatarUrl);
            setStatusMessage('Post added to the feed for this session.');
          }}
          onSubmitHelloSarkar={() => navigate(ROUTES.helloSarkar)}
        />
      ) : (
        <Card
          variant="default"
          padding="md"
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-md border border-light-outline/80 dark:border-dark-outline bg-light-surface-container/30 dark:bg-dark-surface-hover/30"
        >
          <div className="flex items-center gap-sm">
            <div className="w-10 h-10 rounded-full bg-light-primary/10 text-light-primary dark:bg-dark-primary/10 dark:text-dark-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                campaign
              </span>
            </div>
            <div>
              <p className="font-body text-body-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                Join your community conversation
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Sign in to post updates, comment on announcements, and connect with officials.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(ROUTES.login)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md font-semibold bg-light-primary text-light-on-primary hover:opacity-90 dark:bg-dark-primary-container dark:text-dark-primary transition-opacity shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              login
            </span>
            Sign In
          </button>
        </Card>
      )}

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
        <FeedLoadingSkeleton />
      ) : error ? (
        <FeedErrorState message={error} onRetry={() => void reload()} />
      ) : filteredPosts.length === 0 ? (
        <FeedEmptyState
          title={
            searchQuery
              ? 'No matching posts found'
              : activeTab === 'government-notices'
                ? 'No government notices published yet'
                : 'No posts in Following yet'
          }
          description={
            searchQuery
              ? `No feed posts matched "${searchQuery}". Try clearing your search or switching to the national For You feed.`
              : activeTab === 'government-notices'
                ? 'Official municipal and ward announcements will appear here once published by local authorities.'
                : 'Follow community members or switch back to the For You national feed to see updates across Nepal.'
          }
          actionLabel={activeTab === 'government-notices' ? 'View all posts' : 'Show national feed'}
          onAction={() => {
            setSearchQuery('');
            setActiveTab('for-you');
          }}
        />
      ) : (
        filteredPosts.map((post) => {
          const commentsOpen = Boolean(expandedComments[post.id]);
          const geminiOpen = Boolean(expandedGemini[post.id]);

          return (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              onLike={(target) => {
                if (!currentUser) {
                  navigate(ROUTES.login);
                  return;
                }
                toggleLike(target.id);
              }}
              onSave={(target) => {
                if (!currentUser) {
                  navigate(ROUTES.login);
                  return;
                }
                toggleSave(target.id);
              }}
              onShare={handleShare}
              onCommentClick={handleToggleComments}
              onCommentSubmit={(target, text) => {
                if (!currentUser) {
                  navigate(ROUTES.login);
                  return;
                }
                addComment(target.id, currentUser.name, text, currentUser.avatarUrl);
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
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                            onClick={() => navigate(ROUTES.geminiInsights)}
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
        })
      )}
    </>
  );
}

export function ConnectedHomeFeedRightSidebar() {
  const {
    upcomingEvents,
    suggestedCommunities,
    suggestedPeople,
    toggleJoinCommunity,
    toggleFollowPerson,
    dismissPerson,
  } = useHomeFeed();

  return (
    <HomeFeedRightSidebar
      events={upcomingEvents}
      suggestedCommunities={suggestedCommunities}
      suggestedPeople={suggestedPeople}
      onToggleJoinCommunity={toggleJoinCommunity}
      onToggleFollowPerson={toggleFollowPerson}
      onDismissPerson={dismissPerson}
    />
  );
}
