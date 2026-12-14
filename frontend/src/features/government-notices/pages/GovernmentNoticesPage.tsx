import React, { useEffect, useMemo, useState } from 'react';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { GovernmentNotice, NoticeCategory, NoticeFilterState, NoticePriority } from '../types';
import { MOCK_GOVERNMENT_NOTICES } from '../mockData';
import { NoticeCard } from '../components/NoticeCard';
import { NoticeSearch } from '../components/NoticeSearch';
import { NoticeCategoryTabs } from '../components/NoticeCategoryTabs';
import { NoticeFilters } from '../components/NoticeFilters';
import { NoticeEmptyState } from '../components/NoticeEmptyState';

interface GovernmentNoticesPageProps {
  initialNotices?: GovernmentNotice[];
  onSelectNotice?: (noticeId: string) => void;
  onNavigateBack?: () => void;
}

const DEFAULT_FILTERS: NoticeFilterState = {
  searchQuery: '',
  category: 'all',
  priority: 'all',
  issuingAuthority: 'all',
  ward: 'all',
  sortBy: 'latest',
};

interface BackendPublishedNotice {
  id: string;
  title_nepali: string;
  title_english?: string | null;
  category: string;
  ward_number?: number | null;
  issuer: string;
  published_date_ad?: string | null;
  published_at: string;
  summary_nepali?: string | null;
  summary_english?: string | null;
  priority: string;
  original_document_id?: string | null;
}

function mapCategory(cat: string): NoticeCategory {
  const valid: NoticeCategory[] = [
    'announcement',
    'public-safety',
    'education',
    'health',
    'infrastructure',
    'local-administration',
  ];
  return (valid.includes(cat as NoticeCategory) ? cat : 'announcement') as NoticeCategory;
}

function mapPriority(p: string): NoticePriority {
  if (p === 'urgent') return 'urgent';
  if (p === 'high' || p === 'important') return 'important';
  return 'normal';
}

export const GovernmentNoticesPage: React.FC<GovernmentNoticesPageProps> = ({
  initialNotices,
  onSelectNotice,
  onNavigateBack,
}) => {
  const isLive = initialNotices === undefined && Boolean(getStoredAccessToken());
  const [notices, setNotices] = useState<GovernmentNotice[]>(
    initialNotices ?? (isLive ? [] : MOCK_GOVERNMENT_NOTICES),
  );
  const [filters, setFilters] = useState<NoticeFilterState>(DEFAULT_FILTERS);

  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
    void apiClient
      .get<BackendPublishedNotice[]>('/notices')
      .then((rows) => {
        if (cancelled) return;
        setNotices(
          rows.map((row) => ({
            id: row.id,
            referenceNumber: row.id.slice(0, 8).toUpperCase(),
            title: row.title_english || row.title_nepali,
            description:
              row.summary_english || row.summary_nepali || 'Official municipal government notice.',
            issuingAuthority: row.issuer,
            category: mapCategory(row.category),
            priority: mapPriority(row.priority),
            publishedDate: (row.published_date_ad || row.published_at).slice(0, 10),
            wardNumber: row.ward_number ?? undefined,
            location: row.ward_number ? `Ward ${row.ward_number}` : undefined,
            attachmentsCount: row.original_document_id ? 1 : 0,
            isDemo: false,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setNotices([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isLive]);

  const activeNotices = initialNotices ?? notices;

  // Extract unique authorities and wards for filter dropdowns
  const { authorities, wards } = useMemo(() => {
    const authSet = new Set<string>();
    const wardSet = new Set<number>();

    activeNotices.forEach((n) => {
      if (n.issuingAuthority) authSet.add(n.issuingAuthority);
      if (typeof n.wardNumber === 'number') wardSet.add(n.wardNumber);
    });

    return {
      authorities: Array.from(authSet).sort(),
      wards: Array.from(wardSet).sort((a, b) => a - b),
    };
  }, [activeNotices]);

  // Compute category counts
  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<NoticeCategory, number>> = {
      all: activeNotices.length,
    };

    activeNotices.forEach((notice) => {
      counts[notice.category] = (counts[notice.category] || 0) + 1;
    });

    return counts;
  }, [activeNotices]);

  // Filter & Search Logic
  const filteredNotices = useMemo(() => {
    return activeNotices
      .filter((notice) => {
        // Category filter
        if (filters.category !== 'all' && notice.category !== filters.category) {
          return false;
        }

        // Priority filter
        if (filters.priority !== 'all' && notice.priority !== filters.priority) {
          return false;
        }

        // Issuing authority filter
        if (
          filters.issuingAuthority !== 'all' &&
          notice.issuingAuthority !== filters.issuingAuthority
        ) {
          return false;
        }

        // Ward filter
        if (filters.ward !== 'all') {
          if (notice.wardNumber?.toString() !== filters.ward) {
            return false;
          }
        }

        // Search query filter (matches title, authority, reference number, description, or location)
        if (filters.searchQuery.trim()) {
          const query = filters.searchQuery.toLowerCase().trim();
          const matchTitle = notice.title.toLowerCase().includes(query);
          const matchAuth = notice.issuingAuthority.toLowerCase().includes(query);
          const matchRef = notice.referenceNumber.toLowerCase().includes(query);
          const matchDesc = notice.description.toLowerCase().includes(query);
          const matchLoc = notice.location ? notice.location.toLowerCase().includes(query) : false;

          if (!matchTitle && !matchAuth && !matchRef && !matchDesc && !matchLoc) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (filters.sortBy === 'priority') {
          const weight: Record<string, number> = { urgent: 3, important: 2, normal: 1 };
          return weight[b.priority] - weight[a.priority];
        }
        if (filters.sortBy === 'oldest') {
          return new Date(a.publishedDate).getTime() - new Date(b.publishedDate).getTime();
        }
        // Default: 'latest'
        return new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime();
      });
  }, [activeNotices, filters]);

  // Calculate active filter count (excluding default values)
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.category !== 'all') count++;
    if (filters.priority !== 'all') count++;
    if (filters.issuingAuthority !== 'all') count++;
    if (filters.ward !== 'all') count++;
    if (filters.searchQuery.trim() !== '') count++;
    return count;
  }, [filters]);

  const handleUpdateFilters = (newFilters: Partial<NoticeFilterState>) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {onNavigateBack && (
                <button
                  type="button"
                  onClick={onNavigateBack}
                  className="p-2 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                  aria-label="Back to feed"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M10 19l-7-7m0 0l7-7m-7 7h18"
                    />
                  </svg>
                </button>
              )}

              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                  <span className="text-label-xs font-semibold uppercase tracking-wider text-light-primary">
                    Civic Bulletin
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-light-surface-container border border-light-outline text-light-on-surface-variant">
                    {activeNotices.length} Published
                  </span>
                </div>
                <h1 className="text-display-sm sm:text-2xl font-display font-bold text-light-on-surface mt-1">
                  Public Government Notices
                </h1>
              </div>
            </div>

            {/* Official Source Indicator */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container border border-light-outline text-label-xs text-light-on-surface-variant">
              <svg
                className="w-4 h-4 text-light-primary"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
              <span>Verified Municipal & Ministerial Bulletins</span>
            </div>
          </div>

          <p className="text-body-md text-light-on-surface-variant max-w-3xl leading-relaxed">
            Discover verified public announcements, ward service disruptions, municipal assemblies,
            and health advisories issued by local ward offices and government authorities.
          </p>
        </header>

        {/* Search & Category Navigation Bar */}
        <section aria-labelledby="notice-search-section" className="space-y-3">
          <h2 id="notice-search-section" className="sr-only">
            Search and Category Navigation
          </h2>

          <NoticeSearch
            value={filters.searchQuery}
            onChange={(query) => handleUpdateFilters({ searchQuery: query })}
            onClear={() => handleUpdateFilters({ searchQuery: '' })}
            placeholder="Search notices by title, issuing authority, reference number, or keywords..."
          />

          <NoticeCategoryTabs
            activeCategory={filters.category}
            onSelectCategory={(category) => handleUpdateFilters({ category })}
            counts={categoryCounts}
          />
        </section>

        {/* Filter Controls Bar */}
        <section aria-labelledby="filter-section">
          <h2 id="filter-section" className="sr-only">
            Notice Filters
          </h2>
          <NoticeFilters
            filters={filters}
            onFilterChange={handleUpdateFilters}
            onResetFilters={handleResetFilters}
            authorities={authorities}
            wards={wards}
            activeFilterCount={activeFilterCount}
          />
        </section>

        {/* Results Counter / Active Status */}
        <div className="flex items-center justify-between text-label-xs text-light-on-surface-variant pt-1 px-1">
          <span>
            Showing <strong className="text-light-on-surface">{filteredNotices.length}</strong> of{' '}
            {activeNotices.length} notice(s)
          </span>

          {activeFilterCount > 0 && (
            <span className="text-light-primary font-medium">
              Filters applied ({activeFilterCount})
            </span>
          )}
        </div>

        {/* Notices Feed List / Empty State */}
        <section aria-labelledby="notices-list-heading" className="space-y-4">
          <h2 id="notices-list-heading" className="sr-only">
            Government Notices Feed
          </h2>

          {filteredNotices.length > 0 ? (
            <div className="space-y-4">
              {filteredNotices.map((notice) => (
                <NoticeCard
                  key={notice.id}
                  notice={notice}
                  onSelectNotice={onSelectNotice}
                />
              ))}
            </div>
          ) : (
            <NoticeEmptyState
              hasFilters={activeFilterCount > 0}
              onClearFilters={handleResetFilters}
            />
          )}
        </section>

        {/* Civic Transparency Footer Note */}
        <footer className="pt-6 pb-8 border-t border-light-outline text-center space-y-2">
          <p className="text-label-xs text-light-on-surface-variant/80">
            WardWise 2.0 Civic Information Service • Public notices are archived for civic record and public accountability.
          </p>
          <p className="text-[11px] text-light-on-surface-variant/60">
            For urgent municipal grievances or inquiries, please contact your local Ward Office or prepare a draft via Hello Sarkar.
          </p>
        </footer>
      </div>
    </div>
  );
};
