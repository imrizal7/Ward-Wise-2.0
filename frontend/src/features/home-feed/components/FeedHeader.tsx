import { useState } from 'react';
import { Card, IconButton, Input } from '@/components/common';
import { cn } from '@/lib/cn';
import type { FeedTab } from '../types';

export interface FeedHeaderProps {
  activeTab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export function FeedHeader({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
}: FeedHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <Card padding="none" className="px-lg py-sm flex flex-col gap-sm">
      <div className="flex items-center justify-between gap-md">
        <div className="flex items-center gap-md">
          <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Feed
          </h1>
          <div
            className="inline-flex items-center bg-[#FCFAF2] dark:bg-dark-surface-hover p-1 rounded-lg border border-light-outline/60 dark:border-dark-outline shadow-xs"
            role="tablist"
            aria-label="Feed filter"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'for-you'}
              onClick={() => onTabChange('for-you')}
              className={cn(
                'px-md py-xs rounded font-label text-label-md transition-all duration-state-change',
                activeTab === 'for-you'
                  ? 'bg-[#1E3D33] text-white shadow-sm font-semibold'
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
                'px-md py-xs rounded font-label text-label-md transition-all duration-state-change',
                activeTab === 'following'
                  ? 'bg-[#1E3D33] text-white shadow-sm font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
              )}
            >
              Following
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'government-notices'}
              onClick={() => onTabChange('government-notices')}
              className={cn(
                'px-md py-xs rounded font-label text-label-md transition-all duration-state-change inline-flex items-center gap-1.5',
                activeTab === 'government-notices'
                  ? 'bg-[#1E3D33] text-white shadow-sm font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
              )}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                account_balance
              </span>
              Government Notices
            </button>
          </div>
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
