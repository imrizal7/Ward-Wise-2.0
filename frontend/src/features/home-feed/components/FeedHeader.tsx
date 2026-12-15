import { useState } from 'react';
import { Card, IconButton, Input } from '@/components/common';
import { cn } from '@/lib/cn';
import type { FeedTab } from '../types';

export interface FeedHeaderProps {
  activeTab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sourceMode?: 'all' | 'notices';
  onSourceModeChange?: (mode: 'all' | 'notices') => void;
  isAdmin?: boolean;
}

export function FeedHeader({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  sourceMode = 'all',
  onSourceModeChange,
  isAdmin = false,
}: FeedHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <Card padding="none" className="px-lg py-sm flex flex-col gap-sm">
      <div className="flex items-center justify-between gap-md">
        <div className="flex flex-wrap items-center gap-md">
          <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            {isAdmin ? 'Civic Monitoring Feed' : 'Feed'}
          </h1>
          {onSourceModeChange ? (
            <div
              className="inline-flex items-center bg-light-surface-hover dark:bg-dark-surface-hover p-0.5 rounded border border-light-outline dark:border-dark-outline"
              role="group"
              aria-label="Content source filter"
            >
              <button
                type="button"
                aria-pressed={sourceMode === 'all'}
                onClick={() => onSourceModeChange('all')}
                className={cn(
                  'px-md py-xs rounded font-label text-label-md transition-colors duration-state-change',
                  sourceMode === 'all'
                    ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                )}
              >
                All Posts
              </button>
              <button
                type="button"
                aria-pressed={sourceMode === 'notices'}
                onClick={() => onSourceModeChange('notices')}
                className={cn(
                  'px-md py-xs rounded font-label text-label-md transition-colors duration-state-change',
                  sourceMode === 'notices'
                    ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                )}
              >
                Government Notices
              </button>
            </div>
          ) : null}
          {!isAdmin ? (
            <div
              className="inline-flex items-center bg-light-surface-hover dark:bg-dark-surface-hover p-0.5 rounded border border-light-outline dark:border-dark-outline"
              role="tablist"
              aria-label="Feed filter"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'for-you'}
                onClick={() => onTabChange('for-you')}
                className={cn(
                  'px-md py-xs rounded font-label text-label-md transition-colors duration-state-change',
                  activeTab === 'for-you'
                    ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                )}
              >
                For You
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'following'}
                onClick={() => onTabChange('following')}
                className={cn(
                  'px-md py-xs rounded font-label text-label-md transition-colors duration-state-change',
                  activeTab === 'following'
                    ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                )}
              >
                Following
              </button>
            </div>
          ) : null}
        </div>

        <IconButton
          icon="search"
          variant="ghost"
          size="sm"
          aria-label="Search feed"
          aria-expanded={searchOpen || searchQuery.length > 0}
          active={searchOpen || searchQuery.length > 0}
          onClick={() => setSearchOpen((prev) => !prev)}
        />
      </div>

      {searchOpen || searchQuery.length > 0 ? (
        <div className="pt-xs border-t border-light-outline dark:border-dark-outline">
          <Input
            type="search"
            label="Filter feed posts"
            hideLabel
            leftIcon="search"
            inputSize="sm"
            shape="pill"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Filter posts by keyword, community, or location..."
            rightElement={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear feed search"
                  className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              ) : undefined
            }
          />
        </div>
      ) : null}
    </Card>
  );
}
