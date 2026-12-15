import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { PostData, PostOverflowAction, PostVisibility, UserSummary } from '@/types/common';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { ImageLightbox } from './ImageLightbox';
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
  onDelete?: (post: PostData) => void;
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
  onDelete,
  overflowActions,
  headerBadge,
  extraActions,
  commentsSection,
  showCommentInput = true,
  className,
}: PostCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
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

  const isAuthor = Boolean(
    currentUser &&
      (post.author.id === currentUser.id || post.author.name === currentUser.name),
  );
  const isGovNotice = post.sourceType === 'government_notice';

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
    ...(onDelete && isAuthor && !isGovNotice
      ? [
          {
            id: 'delete-post',
            label: 'Delete Post',
            icon: 'delete',
            tone: 'danger' as const,
            onSelect: onDelete,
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
      {post.media ? (() => {
        const isPdf =
          post.media.type === 'pdf' ||
          post.media.url.toLowerCase().endsWith('.pdf') ||
          post.media.url.toLowerCase().includes('.pdf');
        const pdfFileName =
          post.media.url.split('/').pop()?.split('?')[0] || 'Notice_Document.pdf';

        if (isPdf) {
          return (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm p-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline rounded-lg">
              <div className="flex items-center gap-md min-w-0">
                <div className="w-10 h-10 rounded-lg bg-red-100 dark:bg-red-950/40 text-red-600 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[24px]">picture_as_pdf</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {pdfFileName}
                  </p>
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Official Government Notice Document (PDF)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-xs shrink-0 self-end sm:self-auto">
                <a
                  href={post.media.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-light-primary text-light-on-primary hover:opacity-90 flex items-center gap-1 transition-opacity"
                >
                  <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                  Open Document
                </a>
                <a
                  href={post.media.url}
                  download
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">download</span>
                  Download
                </a>
              </div>
            </div>
          );
        }

        return post.media.variant === 'compact-left' ? (
          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-md items-center bg-light-surface-hover/70 dark:bg-dark-surface-hover border border-light-outline dark:border-dark-outline rounded p-sm">
            {post.media.type === 'video' ? (
              <video
                src={post.media.url}
                controls
                className="w-full h-36 object-cover rounded border border-light-outline dark:border-dark-outline"
              />
            ) : (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="w-full h-36 relative block group text-left cursor-zoom-in rounded overflow-hidden"
              >
                <img
                  src={post.media.url}
                  alt={post.media.alt}
                  className="w-full h-full object-cover rounded border border-light-outline dark:border-dark-outline group-hover:opacity-90 transition-opacity"
                />
              </button>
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
            </div>
          </div>
        ) : (
          <div className="w-full rounded overflow-hidden border border-light-outline dark:border-dark-outline bg-light-surface-hover dark:bg-dark-surface-hover">
            {post.media.type === 'video' ? (
              <video src={post.media.url} controls className="w-full max-h-80 object-cover" />
            ) : (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="w-full relative block group text-left cursor-zoom-in"
              >
                <img
                  src={post.media.url}
                  alt={post.media.alt}
                  className="w-full max-h-96 object-cover group-hover:opacity-95 transition-opacity"
                />
                <span className="absolute bottom-2 right-2 bg-black/60 text-white text-[11px] px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 shadow">
                  <span className="material-symbols-outlined text-[14px]">zoom_in</span>
                  Click to enlarge
                </span>
              </button>
            )}
          </div>
        );
      })() : null}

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

      {/* Lightbox Modal for Full-Size Media Preview */}
      {post.media?.url ? (
        <ImageLightbox
          src={lightboxOpen ? post.media.url : null}
          alt={post.media.alt ?? 'Post media attachment'}
          onClose={() => setLightboxOpen(false)}
        />
      ) : null}
    </Card>
  );
}
