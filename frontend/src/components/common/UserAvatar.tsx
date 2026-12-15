import { useState } from 'react';
import { cn } from '@/lib/cn';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface UserAvatarProps {
  name: string;
  src?: string;
  size?: AvatarSize;
  shape?: 'circle' | 'rounded';
  online?: boolean;
  badgeIcon?: string;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-[12px]',
  md: 'w-9 h-9 text-[13px]',
  lg: 'w-11 h-11 text-[15px]',
  xl: 'w-24 h-24 text-[24px]',
};

function getInitials(name: string): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  name,
  src,
  size = 'md',
  shape = 'circle',
  online = false,
  badgeIcon,
  className,
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(src) && !imgError;
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded';

  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)}>
      {showImage ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgError(true)}
          className={cn(
            SIZE_CLASSES[size],
            radiusClass,
            'object-cover border border-light-outline dark:border-dark-outline bg-light-surface-hover dark:bg-dark-surface-hover',
          )}
        />
      ) : (
        <span
          role="img"
          aria-label={name}
          className={cn(
            SIZE_CLASSES[size],
            radiusClass,
            'inline-flex items-center justify-center font-label font-semibold bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container border border-light-outline dark:border-dark-outline select-none',
          )}
        >
          {getInitials(name)}
        </span>
      )}

      {online ? (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-online ring-2 ring-light-surface-container dark:ring-dark-surface-container"
        />
      ) : null}

      {badgeIcon ? (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-light-surface-hover dark:bg-dark-surface-hover border border-light-surface-container dark:border-dark-surface-container flex items-center justify-center"
        >
          <span className="material-symbols-outlined text-[12px] text-light-on-surface dark:text-dark-on-surface">
            {badgeIcon}
          </span>
        </span>
      ) : null}
    </span>
  );
}
