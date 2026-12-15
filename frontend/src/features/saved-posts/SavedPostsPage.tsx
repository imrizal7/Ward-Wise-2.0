import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, IconButton, PostCard } from '@/components/common';
import type { UserSummary } from '@/types/common';
import { SavedPostsHeader } from './components/SavedPostsHeader';
import { SavedPostsRightSidebar } from './components/SavedPostsRightSidebar';
import {
  SavedPostsEmptyState,
  SavedPostsErrorState,
  SavedPostsLoadingSkeleton,
} from './components/SavedPostsStates';
import { useSavedPosts } from './hooks/useSavedPosts';
import type { SavedPostItem } from './types';

export interface SavedPostsPageProps {
  currentUser?: UserSummary;
}

export function SavedPostsPage({ currentUser }: SavedPostsPageProps) {
  const {
    items,
    collections,
    selectedCollectionId,
    searchQuery,
    isLoading,
    error,
    setSelectedCollectionId,
    setSearchQuery,
    reload,
    unsaveItem,
    toggleLikeSavedPost,
    incrementShareSavedPost,
  } = useSavedPosts();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<SavedPostItem | null>(null);

  useEffect(() => {
    if (!viewingItem) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setViewingItem(null);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [viewingItem]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCollectionId !== 'all' && item.collectionId !== selectedCollectionId) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        item.collectionName,
        item.post.content,
        item.post.author.name,
        item.post.community?.name,
        item.post.locationLabel,
        item.post.media?.headline,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [items, selectedCollectionId, searchQuery]);

  const hasFilters = selectedCollectionId !== 'all' || searchQuery.trim().length > 0;

  return (
    <>
      <SavedPostsHeader
        items={items}
        collections={collections}
        selectedCollectionId={selectedCollectionId}
        onSelectCollection={setSelectedCollectionId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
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
        <SavedPostsLoadingSkeleton />
      ) : error ? (
        <SavedPostsErrorState message={error} onRetry={() => void reload()} />
      ) : filteredItems.length === 0 ? (
        <SavedPostsEmptyState
          hasFilters={hasFilters}
          onResetFilters={() => {
            setSelectedCollectionId('all');
            setSearchQuery('');
          }}
        />
      ) : (
        filteredItems.map((item) => (
          <PostCard
            key={item.id}
            post={item.post}
            currentUser={currentUser}
            showCommentInput={false}
            onLike={() => toggleLikeSavedPost(item.id)}
            onShare={() => {
              incrementShareSavedPost(item.id);
              setStatusMessage(`Shared "${item.post.author.name}"'s saved post (session preview).`);
            }}
            onSave={() => {
              unsaveItem(item.id);
              setStatusMessage('Post removed from saved list for this session.');
            }}
            headerBadge={
              <span className="px-sm py-0.5 rounded bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-xs uppercase">
                Saved in {item.collectionName}
              </span>
            }
            extraActions={
              <button
                type="button"
                onClick={() => setViewingItem(item)}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline px-xs py-xs"
              >
                View original
              </button>
            }
            overflowActions={[
              {
                id: 'view-original',
                label: 'Open Original Post',
                icon: 'open_in_new',
                onSelect: () => setViewingItem(item),
              },
              {
                id: 'copy-link',
                label: 'Copy Link',
                icon: 'link',
                onSelect: () => setStatusMessage('Saved post link copied to clipboard.'),
              },
            ]}
          />
        ))
      )}

      {/* Original Post Modal */}
      {viewingItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Original post details"
          className="fixed inset-0 z-50 flex items-center justify-center p-md bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto subtle-scrollbar flex flex-col gap-sm">
            <Card padding="md" className="flex items-center justify-between gap-sm">
              <div className="flex items-center gap-sm min-w-0">
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Original Post
                </span>
                <Link
                  to={viewingItem.originalTo}
                  onClick={() => setViewingItem(null)}
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
                >
                  Open in source stream &gt;
                </Link>
              </div>
              <IconButton
                icon="close"
                size="sm"
                variant="ghost"
                aria-label="Close original post view"
                onClick={() => setViewingItem(null)}
              />
            </Card>
            <PostCard
              post={viewingItem.post}
              currentUser={currentUser}
              showCommentInput={false}
              onLike={() => toggleLikeSavedPost(viewingItem.id)}
              onSave={() => {
                unsaveItem(viewingItem.id);
                setViewingItem(null);
                setStatusMessage('Post removed from saved list for this session.');
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

export function ConnectedSavedPostsRightSidebar() {
  const {
    items,
    collections,
    selectedCollectionId,
    setSelectedCollectionId,
    createCollection,
  } = useSavedPosts();

  return (
    <SavedPostsRightSidebar
      items={items}
      collections={collections}
      selectedCollectionId={selectedCollectionId}
      onSelectCollection={setSelectedCollectionId}
      onCreateCollection={createCollection}
    />
  );
}
