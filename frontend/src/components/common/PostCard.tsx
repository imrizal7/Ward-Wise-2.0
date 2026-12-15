import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { PostData, PostOverflowAction, PostVisibility, UserSummary } from '@/types/common';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { Input } from './Input';
import { UserAvatar } from './UserAvatar';

export interface PostCardProps {
  post: PostData;
  currentUser?: UserSummary;
  onLike?: (post: PostData) => void;
  onCommentClick?: (post: PostData) => void;
  onCommentSubmit?: (post: PostData, commentText: string) => void;
  onShare?: (post: PostData) => void;
  onSave?: (post: PostData) => void;
  overflowActions?: PostOverflowAction[];
  headerBadge?: ReactNode;
  extraActions?: ReactNode;
  commentsSection?: ReactNode;
  showCommentInput?: boolean;
  className?: string;
}

const VISIBILITY_ICON: Record<PostVisibility, { icon: string; label: string }> = {
  public: { icon: 'public', label: 'Public' },
  community: { icon: 'groups', label: 'Community' },
  ward: { icon: 'location_city', label: 'Ward' },
};

export function PostCard({
  post,
  currentUser,
  onLike,
  onCommentClick,
  onCommentSubmit,
  onShare,
  onSave,
  overflowActions,
  headerBadge,
  extraActions,
  commentsSection,
  showCommentInput = true,
  className,
}: PostCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const defaultOverflowActions: PostOverflowAction[] = [
    ...(onSave
      ? [
          {
            id: 'toggle-save',
            label: post.isSaved ? 'Remove from Saved' : 'Save Post',
            icon: 'bookmark',
            onSelect: onSave,
          },
        ]
      : []),
    ...(overflowActions ?? []),
  ];

  const visibilityMeta = VISIBILITY_ICON[post.visibility ?? 'public'];
  const metaSegments = [post.createdAtLabel, post.locationLabel].filter(Boolean).join(' · ');

  const handleCommentFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || !onCommentSubmit) return;
    onCommentSubmit(post, trimmed);
    setCommentText('');
  };

  return (
    <Card
      as="article"
      variant="elevated"
      padding="lg"
      className={cn('flex flex-col gap-sm', className)}
    >
      {/* Header */}
      <header className="flex items-start justify-between gap-sm">
        <div className="flex items-center gap-sm min-w-0">
          <UserAvatar name={post.author.name} src={post.author.avatarUrl} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-xs flex-wrap">
              {post.author.profileTo ? (
                <Link
                  to={post.author.profileTo}
                  className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface leading-tight hover:underline truncate"
                >
                  {post.author.name}
                </Link>
              ) : (
                <h3 className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  {post.author.name}
                </h3>
              )}

              {post.community ? (
                <>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    in
                  </span>
                  {post.community.to ? (
                    <Link
                      to={post.community.to}
                      className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline truncate"
                    >
                      {post.community.name}
                    </Link>
                  ) : (
                    <span className="font-label text-label-md text-light-primary dark:text-dark-primary truncate">
                      {post.community.name}
                    </span>
                  )}
                </>
              ) : null}

              {headerBadge}
            </div>

            <div className="flex items-center gap-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-body text-body-sm">{metaSegments}</span>
              <span aria-hidden="true">·</span>
              <span
                className="material-symbols-outlined text-[14px]"
                aria-label={visibilityMeta.label}
                title={visibilityMeta.label}
              >
                {visibilityMeta.icon}
              </span>
            </div>
          </div>
        </div>

        {/* Overflow Menu */}
        {defaultOverflowActions.length > 0 ? (
          <div ref={menuContainerRef} className="relative shrink-0">
            <IconButton
              icon="more_horiz"
              variant="ghost"
              size="sm"
              aria-label="Post options"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
            />
            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-9 w-56 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline rounded shadow-md py-xs z-20"
              >
                {defaultOverflowActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      action.onSelect(post);
                      setMenuOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center gap-sm px-md py-sm text-left transition-colors duration-state-change hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover',
                      action.tone === 'primary' &&
                        'text-light-primary dark:text-dark-primary font-label text-label-md',
                      action.tone === 'danger' && 'text-alert font-body text-body-md',
                      (!action.tone || action.tone === 'default') &&
                        'text-light-on-surface dark:text-dark-on-surface font-body text-body-md',
                    )}
                  >
                    <span
                      className={cn(
                        'material-symbols-outlined text-[18px]',
                        action.id === 'toggle-save' && post.isSaved && 'material-icon-filled',
                      )}
                      aria-hidden="true"
                    >
                      {action.icon}
                    </span>
                    <span>{action.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Body Content */}
      <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty whitespace-pre-line">
        {post.content}
      </p>

      {/* Optional Media */}
      {post.media ? (
        post.media.variant === 'compact-left' ? (
          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-md items-center bg-light-surface-hover/70 dark:bg-dark-surface-hover border border-light-outline dark:border-dark-outline rounded p-sm">
            {post.media.type === 'video' ? (
              <video
                src={post.media.url}
                controls
                className="w-full h-36 object-cover rounded border border-light-outline dark:border-dark-outline"
              />
            ) : (
              <img
                src={post.media.url}
                alt={post.media.alt}
                className="w-full h-36 object-cover rounded border border-light-outline dark:border-dark-outline"
              />
            )}
            <div className="min-w-0 flex flex-col gap-xs">
              {post.media.categoryLabel ? (
                <span className="font-label text-label-xs text-light-primary dark:text-dark-primary uppercase tracking-wide">
                  {post.media.categoryLabel}
                </span>
              ) : null}
              {post.media.headline ? (
                <h4 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                  {post.media.headline}
                </h4>
              ) : null}
              {post.media.summary ? (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  {post.media.summary}
                </p>
              ) : null}
              {post.media.url && (post.type === 'notice' || post.sourceType === 'government_notice' || Boolean(post.media.categoryLabel?.toLowerCase().includes('notice'))) ? (
                <a
                  href={post.media.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary hover:underline mt-1"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    description
                  </span>
                  View Original Document
                </a>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="w-full rounded overflow-hidden border border-light-outline dark:border-dark-outline bg-light-surface-hover dark:bg-dark-surface-hover">
            {post.media.type === 'video' ? (
              <video src={post.media.url} controls className="w-full max-h-80 object-cover" />
            ) : (
              <img
                src={post.media.url}
                alt={post.media.alt}
                className="w-full h-56 object-cover"
              />
            )}
          </div>
        )
      ) : null}

      {/* Media Attachments / Documents */}
      {post.mediaAttachments && post.mediaAttachments.length > 0 ? (
        <div className="flex flex-wrap gap-sm">
          {post.mediaAttachments
            .filter((att) => att.url)
            .map((att, idx) => (
              <a
                key={idx}
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-light-outline/80 dark:border-dark-outline bg-light-surface-container/50 dark:bg-dark-surface-hover text-light-primary dark:text-dark-primary font-label text-label-sm hover:underline"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  description
                </span>
                {att.label || 'View Original Document'}
              </a>
            ))}
        </div>
      ) : null}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-sm pt-xs border-t border-light-outline dark:border-dark-outline">
        <div className="flex flex-wrap items-center gap-xs">
          <button
            type="button"
            onClick={() => onLike?.(post)}
            aria-pressed={Boolean(post.isLiked)}
            className={cn(
              'inline-flex items-center gap-xs px-sm py-xs rounded transition-colors duration-state-change',
              post.isLiked
                ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                : 'bg-light-surface-hover text-light-on-surface-variant hover:bg-light-outline dark:bg-dark-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-outline',
            )}
          >
            <span
              className={cn(
                'material-symbols-outlined text-[16px]',
                post.isLiked && 'material-icon-filled',
              )}
              aria-hidden="true"
            >
              thumb_up
            </span>
            <span className="font-label text-label-md tabular-nums">
              Like · {post.likeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onCommentClick?.(post)}
            className="inline-flex items-center gap-xs px-sm py-xs rounded bg-light-surface-hover text-light-on-surface-variant hover:bg-light-outline dark:bg-dark-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-outline transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chat_bubble_outline
            </span>
            <span className="font-label text-label-md tabular-nums">
              Comment · {post.commentCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onShare?.(post)}
            className="inline-flex items-center gap-xs px-sm py-xs rounded bg-light-surface-hover text-light-on-surface-variant hover:bg-light-outline dark:bg-dark-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-outline transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              share
            </span>
            <span className="font-label text-label-md tabular-nums">
              Share · {post.shareCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSave?.(post)}
            aria-pressed={Boolean(post.isSaved)}
            className={cn(
              'inline-flex items-center gap-xs px-sm py-xs rounded transition-colors duration-state-change',
              post.isSaved
                ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                : 'bg-light-surface-hover text-light-on-surface-variant hover:bg-light-outline dark:bg-dark-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-outline',
            )}
          >
            <span
              className={cn(
                'material-symbols-outlined text-[16px]',
                post.isSaved && 'material-icon-filled',
              )}
              aria-hidden="true"
            >
              bookmark
            </span>
            <span className="font-label text-label-md">
              {post.isSaved ? 'Saved' : 'Save'}
            </span>
          </button>
        </div>

        {extraActions ? <div className="flex items-center gap-xs">{extraActions}</div> : null}
      </div>

      {/* Optional Expanded Comments */}
      {commentsSection ? (
        <div className="pt-xs border-t border-light-outline dark:border-dark-outline flex flex-col gap-xs">
          {commentsSection}
        </div>
      ) : null}

      {/* Inline Quick Comment Input */}
      {showCommentInput && onCommentSubmit ? (
        <form
          onSubmit={handleCommentFormSubmit}
          className="pt-xs border-t border-light-outline dark:border-dark-outline flex items-center gap-sm"
        >
          <UserAvatar name={currentUser?.name ?? 'User'} src={currentUser?.avatarUrl} size="sm" />
          <Input
            type="text"
            inputSize="sm"
            shape="pill"
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder="Write a comment..."
            aria-label="Write a comment"
            containerClassName="flex-1"
          />
        </form>
      ) : null}
    </Card>
  );
}
