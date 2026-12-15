import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type {
  CommunityShortcut,
  LocalPulseItem,
  NavItem,
  UserSummary,
} from '@/types/common';
import { UserAvatar } from '@/components/common/UserAvatar';

export interface LeftSidebarHighlightLink {
  label: string;
  to: string;
  icon?: ReactNode;
}

export interface LeftSidebarProps {
  navItems: NavItem[];
  currentUser?: UserSummary;
  profileTo?: string;
  loginTo?: string;
  communities?: CommunityShortcut[];
  highlightLink?: LeftSidebarHighlightLink;
  localPulse?: LocalPulseItem[];
  extraContent?: ReactNode;
  footerText?: string;
  onNavigate?: () => void;
  className?: string;
}

export function LeftSidebarContent({
  navItems,
  currentUser,
  profileTo = '/profile',
  loginTo = '/login',
  communities,
  highlightLink,
  localPulse,
  extraContent,
  footerText = 'Privacy · Terms · Guidelines · © 2026',
  onNavigate,
}: LeftSidebarProps) {
  return (
    <div className="flex flex-col justify-between h-full">
      <div>
        {/* User Profile Summary */}
        {currentUser ? (
          <>
            <Link
              to={profileTo}
              onClick={onNavigate}
              className="flex items-center gap-sm px-sm py-sm rounded hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-hover/60 transition-colors duration-state-change mb-xs"
            >
              <UserAvatar
                name={currentUser.name}
                src={currentUser.avatarUrl}
                size="md"
                online={currentUser.isOnline}
              />
              <div className="min-w-0">
                <p className="font-body text-body-md-strong text-light-on-surface dark:text-dark-on-surface truncate">
                  {currentUser.name}
                </p>
                {currentUser.location || currentUser.subtitle ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {currentUser.location ?? currentUser.subtitle}
                  </p>
                ) : null}
              </div>
            </Link>
            <hr className="border-light-outline/80 dark:border-dark-outline my-xs mx-xs" />
          </>
        ) : (
          <>
            <div className="px-sm py-sm rounded border border-dashed border-light-outline/80 dark:border-dark-outline mb-xs bg-light-surface-container/40 dark:bg-dark-surface-hover/40">
              <p className="font-body text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                Welcome to WardWise
              </p>
              <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mb-xs">
                Sign in to participate in your local ward and community.
              </p>
              <Link
                to={loginTo}
                onClick={onNavigate}
                className="inline-flex items-center justify-center gap-xs w-full py-1.5 rounded font-label text-label-sm font-medium bg-light-primary text-light-on-primary hover:opacity-90 transition-opacity"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  login
                </span>
                Sign In
              </Link>
            </div>
            <hr className="border-light-outline/80 dark:border-dark-outline my-xs mx-xs" />
          </>
        )}

        {/* Primary Navigation */}
        <ul className="flex flex-col gap-0.5">
          {navItems.map((item) => (
            <li key={item.id}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between gap-sm px-sm py-xs rounded transition-colors duration-state-change',
                    isActive
                      ? 'bg-light-surface-container dark:bg-dark-surface-hover border border-light-outline dark:border-dark-outline shadow-sm'
                      : 'hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-hover/60 border border-transparent',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex items-center gap-sm min-w-0">
                      <span
                        className={cn(
                          'material-symbols-outlined text-[20px]',
                          isActive
                            ? 'text-light-primary dark:text-dark-primary material-icon-filled'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                        )}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span
                        className={cn(
                          'font-body truncate text-light-on-surface dark:text-dark-on-surface',
                          isActive ? 'text-body-md-strong' : 'text-body-md',
                        )}
                      >
                        {item.label}
                      </span>
                    </div>
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                      <span className="px-xs py-0.5 rounded-full bg-alert text-on-alert font-label text-label-xs">
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Community Shortcuts */}
        {communities && communities.length > 0 ? (
          <>
            <hr className="border-light-outline/80 dark:border-dark-outline my-sm mx-xs" />
            <div className="px-sm mb-xs flex items-center justify-between">
              <h2 className="font-label text-label-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Communities
              </h2>
            </div>
            <ul className="flex flex-col gap-0.5">
              {communities.map((community) => (
                <li key={community.id}>
                  <Link
                    to={community.to}
                    onClick={onNavigate}
                    className="flex items-center gap-sm px-sm py-xs rounded hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-hover/60 transition-colors duration-state-change"
                  >
                    <UserAvatar
                      name={community.name}
                      src={community.avatarUrl}
                      size="xs"
                      shape="rounded"
                    />
                    <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {community.name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {/* Highlight Feature Link (e.g., Gemini Insights) */}
        {highlightLink ? (
          <>
            <hr className="border-light-outline/80 dark:border-dark-outline my-sm mx-xs" />
            <Link
              to={highlightLink.to}
              onClick={onNavigate}
              className="flex items-center gap-sm px-sm py-xs rounded bg-light-primary-container text-light-on-primary-container hover:bg-light-outline dark:bg-dark-primary-container dark:text-dark-on-primary-container dark:hover:opacity-90 transition-colors duration-state-change"
            >
              {highlightLink.icon ? (
                <span className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                  {highlightLink.icon}
                </span>
              ) : null}
              <span className="font-label text-label-md">{highlightLink.label}</span>
            </Link>
          </>
        ) : null}

        {/* Local Pulse */}
        {localPulse && localPulse.length > 0 ? (
          <>
            <hr className="border-light-outline/80 dark:border-dark-outline my-sm mx-xs" />
            <div className="px-sm mb-xs flex items-center justify-between">
              <h2 className="font-label text-label-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Local Pulse
              </h2>
              <span className="w-2 h-2 rounded-full bg-online shrink-0" aria-hidden="true" />
            </div>
            <ul className="flex flex-col gap-0.5">
              {localPulse.map((pulse) => (
                <li key={pulse.id}>
                  <Link
                    to={pulse.to}
                    onClick={onNavigate}
                    className="flex items-start gap-sm px-sm py-xs rounded hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-hover/60 transition-colors duration-state-change"
                  >
                    <span
                      className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary mt-0.5 shrink-0"
                      aria-hidden="true"
                    >
                      {pulse.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface leading-snug text-balance">
                        {pulse.title}
                      </p>
                      <p className="font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {pulse.meta}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {extraContent ? <div className="mt-sm">{extraContent}</div> : null}
      </div>

      {footerText ? (
        <footer className="px-sm pt-sm pb-xs">
          <p className="font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            {footerText}
          </p>
        </footer>
      ) : null}
    </div>
  );
}

export function LeftSidebar({ className, ...props }: LeftSidebarProps) {
  return (
    <aside
      aria-label="Left navigation"
      className={cn(
        'hidden lg:flex flex-col w-[248px] xl:w-[264px] shrink-0 sticky top-[68px] h-[calc(100vh-80px)] overflow-y-auto subtle-scrollbar frosted-sidebar rounded p-sm',
        className,
      )}
    >
      <LeftSidebarContent {...props} />
    </aside>
  );
}
