import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Card, PostCard, UserAvatar } from '@/components/common';
import type { PostData, UserSummary } from '@/types/common';
import { useProfile } from './hooks/useProfile';
import { ProfileHeader } from './components/ProfileHeader';
import { ProfileRightSidebar } from './components/ProfileRightSidebar';
import { ProfileErrorState, ProfileLoadingSkeleton } from './components/ProfileStates';

export interface ProfilePageProps {
  currentUser: UserSummary;
}

export function ProfilePage({ currentUser }: ProfilePageProps) {
  const { id } = useParams<{ id?: string }>();
  const {
    profile,
    isLoading,
    error,
    activeTab,
    setActiveTab,
    loadProfile,
    toggleFollowProfile,
    updateProfile,
    toggleLikePost,
    toggleSavePost,
    incrementSharePost,
    addCommentToPost,
  } = useProfile();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    void loadProfile(id);
  }, [id, loadProfile]);

  if (isLoading) {
    return <ProfileLoadingSkeleton />;
  }

  if (error || !profile) {
    return (
      <ProfileErrorState
        message={error ?? 'Profile details could not be loaded.'}
        onRetry={() => void loadProfile(id)}
      />
    );
  }

  const isOwnDefaultProfile = !id && currentUser.id !== profile.id;
  const displayProfile = isOwnDefaultProfile
    ? {
        ...profile,
        id: currentUser.id,
        name: currentUser.name,
        avatarUrl: currentUser.avatarUrl,
        location: currentUser.location ?? currentUser.subtitle,
        roleTag: currentUser.subtitle ?? profile.roleTag,
        bio: currentUser.subtitle ? `Signed in as ${currentUser.name} (${currentUser.subtitle}).` : profile.bio,
        isOwnProfile: true,
        posts: [],
      }
    : profile;

  const handleShare = (post: PostData) => {
    incrementSharePost(post.id);
    setStatusMessage(`Shared "${post.author.name}"'s post (session preview).`);
  };

  return (
    <>
      <ProfileHeader
        profile={displayProfile}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onToggleFollow={toggleFollowProfile}
        onUpdateProfile={(input) => {
          updateProfile(input);
          setStatusMessage('Profile changes applied for this session only.');
        }}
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

      {activeTab === 'posts' ? (
        displayProfile.posts.length > 0 ? (
          displayProfile.posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              onLike={(target) => toggleLikePost(target.id)}
              onSave={(target) => toggleSavePost(target.id)}
              onShare={handleShare}
              onCommentSubmit={(target, text) => {
                addCommentToPost(target.id);
                setStatusMessage(`Commented on ${target.author.name}'s post: "${text}"`);
              }}
              overflowActions={[
                {
                  id: 'copy-link',
                  label: 'Copy Link',
                  icon: 'link',
                  onSelect: () => setStatusMessage('Post link copied to clipboard.'),
                },
              ]}
            />
          ))
        ) : (
          <Card as="section" padding="lg" className="flex flex-col gap-xs">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              No posts yet
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {displayProfile.name} has not shared any public posts yet.
            </p>
          </Card>
        )
      ) : null}

      {activeTab === 'about' ? (
        <Card as="section" padding="lg" className="flex flex-col gap-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            About {displayProfile.name}
          </h2>
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            {displayProfile.bio}
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-sm pt-sm border-t border-light-outline dark:border-dark-outline">
            {displayProfile.publicLocation ? (
              <div>
                <dt className="font-label text-label-xs uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Public Location
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {displayProfile.publicLocation}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="font-label text-label-xs uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Member Since
              </dt>
              <dd className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {displayProfile.joinedLabel}
              </dd>
            </div>
          </dl>
        </Card>
      ) : null}

      {activeTab === 'communities' ? (
        <Card as="section" padding="lg" className="flex flex-col gap-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Communities ({displayProfile.communities.length})
          </h2>
          {displayProfile.communities.length > 0 ? (
            <ul className="flex flex-col gap-sm">
              {displayProfile.communities.map((community) => (
                <li key={community.id}>
                  <Link
                    to={community.to}
                    className="flex items-center justify-between gap-sm p-sm rounded bg-light-surface-hover/60 dark:bg-dark-surface-hover/60 hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover transition-colors duration-state-change"
                  >
                    <div className="flex items-center gap-sm min-w-0">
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
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {[community.roleLabel, community.memberCountLabel]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Not a member of any communities yet.
            </p>
          )}
        </Card>
      ) : null}

      {activeTab === 'followers' ? (
        <Card as="section" padding="lg" className="flex flex-col gap-sm">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Followers ({displayProfile.followerCount})
          </h2>
          {displayProfile.followers.length > 0 ? (
            <ul className="flex flex-col gap-sm">
              {displayProfile.followers.map((follower) => (
                <li key={follower.id}>
                  <Link
                    to={follower.profileTo}
                    className="flex items-center gap-sm p-sm rounded bg-light-surface-hover/60 dark:bg-dark-surface-hover/60 hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover transition-colors duration-state-change"
                  >
                    <UserAvatar name={follower.name} src={follower.avatarUrl} size="md" />
                    <div className="min-w-0">
                      <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                        {follower.name}
                      </p>
                      {follower.subtitle ? (
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {follower.subtitle}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No public followers listed yet.
            </p>
          )}
        </Card>
      ) : null}

      {activeTab === 'saved' ? (
        displayProfile.isOwnProfile ? (
          <div className="flex flex-col gap-md">
            <Card as="section" padding="lg" className="flex flex-wrap items-center justify-between gap-sm">
              <div>
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Saved Posts
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Manage your bookmarked posts and collections in one place.
                </p>
              </div>
              <Link
                to={ROUTES.savedPosts}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
              >
                Open Saved Posts &gt;
              </Link>
            </Card>
            {displayProfile.savedPreviewPosts.map((post) => (
              <PostCard key={post.id} post={post} currentUser={currentUser} showCommentInput={false} />
            ))}
          </div>
        ) : (
          <Card as="section" padding="lg" className="flex flex-col gap-xs">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Saved posts are private
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Bookmarks are only visible to the profile owner.
            </p>
          </Card>
        )
      ) : null}
    </>
  );
}

export function ConnectedProfileRightSidebar() {
  const { profile } = useProfile();
  return <ProfileRightSidebar profile={profile} />;
}
