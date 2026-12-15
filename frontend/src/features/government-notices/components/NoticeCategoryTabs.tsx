import React from 'react';
import { NoticeCategory } from '../types';
import { CATEGORY_LABELS } from '../types';

interface NoticeCategoryTabsProps {
  activeCategory: NoticeCategory;
  onSelectCategory: (category: NoticeCategory) => void;
  counts?: Partial<Record<NoticeCategory, number>>;
}

const CATEGORIES: NoticeCategory[] = [
  'all',
  'announcement',
  'public-safety',
  'education',
  'health',
  'infrastructure',
  'local-administration',
];

export const NoticeCategoryTabs: React.FC<NoticeCategoryTabsProps> = ({
  activeCategory,
  onSelectCategory,
  counts,
}) => {
  return (
    <div className="w-full border-b border-light-outline overflow-x-auto scrollbar-none py-1">
      <nav className="flex space-x-2 min-w-max" aria-label="Notice categories">
        {CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          const count = counts?.[category];

          return (
            <button
              key={category}
              onClick={() => onSelectCategory(category)}
              className={`px-3.5 py-2 text-label-md font-medium rounded-t transition-colors whitespace-nowrap flex items-center gap-2 border-b-2 -mb-1 ${
                isActive
                  ? 'border-light-primary text-light-primary bg-light-primary-container/40 font-semibold'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span>{CATEGORY_LABELS[category] || category}</span>
              {typeof count === 'number' && (
                <span
                  className={`text-label-xs px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-high text-light-on-surface-variant'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
