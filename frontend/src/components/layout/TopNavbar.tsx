import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/cn';
import type { NavItem, UserSummary } from '@/types/common';
import { IconButton } from '@/components/common/IconButton';
import { Input } from '@/components/common/Input';
import { UserAvatar } from '@/components/common/UserAvatar';

export interface TopNavbarProps {
  navItems: NavItem[];
  currentUser?: UserSummary;
  homeTo?: string;
  profileTo?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: (value: string) => void;
  onCreateClick?: () => void;
  onMenuToggle?: () => void;
  onAccountClick?: () => void;
  showThemeToggle?: boolean;
  rightActions?: ReactNode;
}

export function TopNavbar({
  navItems,
  currentUser,
  homeTo = '/',
  profileTo = '/profile',
  searchPlaceholder = 'Search Nepal Community',
  searchValue,
  onSearchChange,
  onSearchSubmit,
  onCreateClick,
  onMenuToggle,
  onAccountClick,
  showThemeToggle = true,
  rightActions,
}: TopNavbarProps) {
  const { isDark, toggleTheme } = useTheme();
  const [internalSearch, setInternalSearch] = useState('');
  const query = searchValue !== undefined ? searchValue : internalSearch;

  const handleSearchInput = (value: string) => {
    if (searchValue === undefined) {
      setInternalSearch(value);
    }
    onSearchChange?.(value);
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearchSubmit?.(query);
  };

  return (
    <header className="fixed top-0 left-0 right-0 h-14 bg-light-surface-container/85 dark:bg-dark-surface-container/85 backdrop-blur-md border-b border-light-outline dark:border-dark-outline z-40 px-md flex items-center justify-between gap-md">
      {/* Left: Brand + Search */}
      <div className="flex items-center gap-sm min-w-0 flex-1 md:flex-initial lg:w-[248px] xl:w-[264px]">
        {onMenuToggle ? (
          <IconButton
            icon="menu"
            variant="ghost"
            size="md"
            aria-label="Toggle navigation menu"
            onClick={onMenuToggle}
            className="lg:hidden"
          />
        ) : null}

        <Link
          to={homeTo}
          aria-label="WardWise Home"
          className="shrink-0 w-9 h-9 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <svg
            className="w-5 h-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
        </Link>

        <form onSubmit={handleFormSubmit} className="flex-1 min-w-0">
          <Input
            type="search"
            label="Search"
            hideLabel
            leftIcon="search"
            shape="pill"
            inputSize="md"
            value={query}
            onChange={(event) => handleSearchInput(event.target.value)}
            placeholder={searchPlaceholder}
          />
        </form>
      </div>

      {/* Center: Primary Navigation Tabs */}
      <nav
        aria-label="Primary"
        className="hidden md:flex items-center justify-center h-full flex-1 max-w-[560px]"
      >
        {navItems.map((item) => (
          <NavLink
            key={item.id}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'relative flex items-center justify-center gap-xs flex-1 px-sm transition-colors duration-state-change ease-state-change',
                isActive
                  ? 'h-full text-light-primary dark:text-dark-primary border-b-[3px] border-light-primary dark:border-dark-primary'
                  : 'h-11 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative inline-flex items-center">
                  <span
                    className={cn(
                      'material-symbols-outlined text-[20px]',
                      isActive && 'material-icon-filled',
                    )}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-xs rounded-full bg-alert text-on-alert font-label text-label-xs flex items-center justify-center">
                      {item.badgeCount > 99 ? '99+' : item.badgeCount}
                    </span>
                  ) : null}
                </span>
                <span className="hidden xl:inline font-label text-label-md truncate">
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Right: Utility Actions & Account */}
      <div className="flex items-center justify-end gap-sm lg:w-[248px] xl:w-[264px]">
        {onCreateClick ? (
          <IconButton
            icon="add"
            variant="surface"
            size="md"
            aria-label="Create post"
            onClick={onCreateClick}
          />
        ) : null}

        {showThemeToggle ? (
          <IconButton
            icon={isDark ? 'light_mode' : 'dark_mode'}
            variant="surface"
            size="md"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
          />
        ) : null}

        {rightActions}

        {currentUser ? (
          onAccountClick ? (
            <button
              type="button"
              onClick={onAccountClick}
              aria-label="Account menu"
              className="relative inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <UserAvatar
                name={currentUser.name}
                src={currentUser.avatarUrl}
                size="md"
                badgeIcon="keyboard_arrow_down"
              />
            </button>
          ) : (
            <Link
              to={profileTo}
              aria-label={`${currentUser.name} profile`}
              className="relative inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <UserAvatar name={currentUser.name} src={currentUser.avatarUrl} size="md" />
            </Link>
          )
        ) : null}
      </div>
    </header>
  );
}
