import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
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
  loginTo?: string;
  adminTo?: string;
  isAdmin?: boolean;
  onLogout?: () => void;
  roleLabel?: string;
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
  loginTo = '/login',
  adminTo = '/admin',
  isAdmin = false,
  onLogout,
  roleLabel,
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
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const query = searchValue !== undefined ? searchValue : internalSearch;

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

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
          <span
            className="material-symbols-outlined material-icon-filled text-[20px]"
            aria-hidden="true"
          >
            eco
          </span>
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
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => {
                if (onAccountClick) {
                  onAccountClick();
                } else {
                  setAccountMenuOpen((prev) => !prev);
                }
              }}
              aria-label="Account menu"
              aria-haspopup="true"
              aria-expanded={accountMenuOpen}
              className="relative inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <UserAvatar
                name={currentUser.name}
                src={currentUser.avatarUrl}
                size="md"
                badgeIcon="keyboard_arrow_down"
              />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Account options"
                className="absolute right-0 top-12 mt-1 w-64 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline shadow-lg py-2 z-50 animate-in fade-in slide-in-from-top-1"
              >
                <div className="px-4 py-2 border-b border-light-outline/60 dark:border-dark-outline/60">
                  <p className="font-body text-body-md font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {currentUser.name}
                  </p>
                  {currentUser.subtitle && (
                    <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {currentUser.subtitle}
                    </p>
                  )}
                  {roleLabel && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide uppercase bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-primary">
                      {roleLabel}
                    </span>
                  )}
                </div>

                {isAdmin && (
                  <Link
                    to={adminTo}
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-light-primary dark:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-hover font-medium transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      admin_panel_settings
                    </span>
                    Admin Dashboard
                  </Link>
                )}

                <Link
                  to={profileTo}
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-hover transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    person
                  </span>
                  Profile
                </Link>

                {onLogout && (
                  <>
                    <hr className="my-1 border-light-outline/60 dark:border-dark-outline/60" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-alert hover:bg-alert/10 transition-colors text-left font-medium"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        logout
                      </span>
                      Sign Out
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <Link
            to={loginTo}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-md font-semibold bg-light-primary text-light-on-primary hover:opacity-90 dark:bg-dark-primary-container dark:text-dark-primary transition-opacity shrink-0"
            aria-label="Sign In"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              login
            </span>
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </header>
  );
}
