import type { SavedCollection, SavedPostItem, SavedPostsAdapter, SavedPostsPayload } from '../types';

/**
 * Isolated mock adapter for Saved Posts.
 * Initialized with empty collections and items. Real data is loaded from the backend API.
 */
const INITIAL_COLLECTIONS: SavedCollection[] = [];

const INITIAL_SAVED_ITEMS: SavedPostItem[] = [];

let collectionsStore: SavedCollection[] = INITIAL_COLLECTIONS.map((c) => ({ ...c }));
let itemsStore: SavedPostItem[] = INITIAL_SAVED_ITEMS.map((item) => ({
  ...item,
  post: { ...item.post },
}));

export function resetSavedPostsMockStore(
  items: SavedPostItem[] = INITIAL_SAVED_ITEMS,
  collections: SavedCollection[] = INITIAL_COLLECTIONS,
): void {
  itemsStore = items.map((item) => ({
    ...item,
    post: { ...item.post },
  }));
  collectionsStore = collections.map((c) => ({ ...c }));
}

export const savedPostsMockAdapter: SavedPostsAdapter = {
  isMock: true,

  async fetchSavedPosts(): Promise<SavedPostsPayload> {
    return {
      items: itemsStore.map((item) => ({
        ...item,
        post: { ...item.post },
      })),
      collections: collectionsStore.map((collection) => ({ ...collection })),
    };
  },
};
