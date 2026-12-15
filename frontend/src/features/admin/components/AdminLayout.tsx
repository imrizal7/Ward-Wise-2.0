import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/common';
import { useAuth } from '@/features/auth';

const NAV_ITEMS = [
  { label: 'Overview', to: '/admin' },
  { label: 'Grievance Queue', to: '/admin/grievances' },
  { label: 'Notice Queue', to: '/admin/notices' },
  { label: 'Upload Notice', to: '/admin/upload' },
  { label: 'Publication History', to: '/admin/history' },
  { label: 'Audit Activity', to: '/admin/audit' },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-[75vh] bg-[#FCFAF2] space-y-5">
      <header className="rounded-xl border border-[#E5E0D0] bg-white px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3D33]/75">
              WardWise Admin Portal
            </p>
            <p className="mt-0.5 text-sm text-[#5A6B64]">
              Signed in as{' '}
              <span className="font-semibold text-[#1E3D33]">{user?.full_name}</span>{' '}
              ({user?.role})
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={logout}>
            Sign out
          </Button>
        </div>

        <nav aria-label="Admin navigation" className="mt-4 flex flex-wrap gap-2 border-t border-[#E5E0D0] pt-3">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.to === '/admin'
                ? location.pathname === '/admin'
                : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1E3D33] text-white'
                    : 'text-[#1E3D33] hover:bg-[#1E3D33]/10'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main>{children}</main>
    </div>
  );
}
