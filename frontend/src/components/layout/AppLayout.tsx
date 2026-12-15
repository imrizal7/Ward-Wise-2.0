import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type {
  CommunityShortcut,
  LocalPulseItem,
  NavItem,
  UserSummary,
} from '@/types/common';
import { IconButton } from '@/components/common/IconButton';
import { LeftSidebar, LeftSidebarContent, type LeftSidebarHighlightLink } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { TopNavbar } from './TopNavbar';

export interface AppLayoutProps {
  children: ReactNode;
  topNavItems: NavItem[];
  sidebarNavItems?: NavItem[];
  currentUser?: UserSummary;
  homeTo?: string;
  profileTo?: string;
  loginTo?: string;
  adminTo?: string;
  isAdmin?: boolean;
  onLogout?: () => void;
  roleLabel?: string;
  communities?: CommunityShortcut[];
  highlightLink?: LeftSidebarHighlightLink;
  localPulse?: LocalPulseItem[];
  leftSidebarExtra?: ReactNode;
  rightSidebar?: ReactNode;
  rightSidebarLabel?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: (value: string) => void;
  onCreateClick?: () => void;
  onAccountClick?: () => void;
  topNavRightActions?: ReactNode;
  showThemeToggle?: boolean;
  mainClassName?: string;
}

export function AppLayout({
  children,
  topNavItems,
  sidebarNavItems,
  currentUser,
  homeTo = '/',
  profileTo = '/profile',
  loginTo = '/login',
  adminTo = '/admin',
  isAdmin = false,
  onLogout,
  roleLabel,
  communities,
  highlightLink,
  localPulse,
  leftSidebarExtra,
  rightSidebar,
  rightSidebarLabel,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  onCreateClick,
  onAccountClick,
  topNavRightActions,
  showThemeToggle = true,
  mainClassName,
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const resolvedSidebarNav = sidebarNavItems ?? topNavItems;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen relative text-light-on-surface dark:text-dark-on-surface font-body">
      {/* Continuous atmospheric backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none atmospheric-canvas" />

      <TopNavbar
        navItems={topNavItems}
        currentUser={currentUser}
        homeTo={homeTo}
        profileTo={profileTo}
        loginTo={loginTo}
        adminTo={adminTo}
        isAdmin={isAdmin}
        onLogout={onLogout}
        roleLabel={roleLabel}
        searchPlaceholder={searchPlaceholder}
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        onSearchSubmit={onSearchSubmit}
        onCreateClick={onCreateClick}
        onMenuToggle={() => setMobileMenuOpen((prev) => !prev)}
        onAccountClick={onAccountClick}
        showThemeToggle={showThemeToggle}
        rightActions={topNavRightActions}
      />

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 w-[280px] max-w-[85vw] h-full overflow-y-auto subtle-scrollbar frosted-sidebar p-sm flex flex-col"
          >
            <div className="flex items-center justify-between px-sm pb-sm">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                WardWise
              </span>
              <IconButton
                icon="close"
                variant="ghost"
                size="sm"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              />
            </div>
            <LeftSidebarContent
              navItems={resolvedSidebarNav}
              currentUser={currentUser}
              profileTo={profileTo}
              loginTo={loginTo}
              communities={communities}
              highlightLink={highlightLink}
              localPulse={localPulse}
              extraContent={leftSidebarExtra}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      {/* Three-column compact floating card shell */}
      <div className="pt-14 pb-16 md:pb-lg min-h-screen max-w-[1680px] mx-auto px-sm sm:px-lg py-lg flex items-start gap-lg">
        <LeftSidebar
          navItems={resolvedSidebarNav}
          currentUser={currentUser}
          profileTo={profileTo}
          loginTo={loginTo}
          communities={communities}
          highlightLink={highlightLink}
          localPulse={localPulse}
          extraContent={leftSidebarExtra}
        />

        <main className={cn('flex-1 min-w-0 flex flex-col gap-md', mainClassName)}>
          {children}
        </main>

        {rightSidebar ? (
          <RightSidebar ariaLabel={rightSidebarLabel}>{rightSidebar}</RightSidebar>
        ) : null}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border-t border-light-outline dark:border-dark-outline z-40 px-xs flex items-center justify-around"
      >
        {topNavItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.id}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) =>
              cn(
                'relative flex flex-col items-center justify-center flex-1 h-full px-xs transition-colors duration-state-change',
                isActive
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
              )
            }
          >
            {({ isActive }) => (
              <span className="relative inline-flex items-center">
                <span
                  className={cn(
                    'material-symbols-outlined text-[22px]',
                    isActive && 'material-icon-filled',
                  )}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                  <span className="absolute -top-1 -right-2 min-w-4 h-4 px-xs rounded-full bg-alert text-on-alert font-label text-label-xs flex items-center justify-center">
                    {item.badgeCount > 99 ? '99+' : item.badgeCount}
                  </span>
                ) : null}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
