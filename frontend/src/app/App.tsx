import { useMemo } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Card } from '@/components/common';
import { AppLayout } from '@/components/layout';
import {
  CommunitiesPage,
  CommunitiesProvider,
  CommunityDetailPage,
  ConnectedCommunityDetailRightSidebar,
} from '@/features/communities';
import {
  ConnectedEventsRightSidebar,
  EventsPage,
  EventsProvider,
} from '@/features/events';
import {
  ConnectedExploreRightSidebar,
  ExplorePage,
  ExploreProvider,
} from '@/features/explore';
import {
  ConnectedHomeFeedRightSidebar,
  HomeFeedPage,
  HomeFeedProvider,
  useHomeFeed,
} from '@/features/home-feed';
import {
  ConnectedNotificationsRightSidebar,
  NotificationsPage,
  NotificationsProvider,
  useNotifications,
} from '@/features/notifications';
import {
  ConnectedProfileRightSidebar,
  ProfilePage,
  ProfileProvider,
} from '@/features/profile';
import {
  ConnectedSavedPostsRightSidebar,
  SavedPostsPage,
  SavedPostsProvider,
} from '@/features/saved-posts';
import type { CommunityShortcut, LocalPulseItem, UserSummary } from '@/types/common';
import { GeminiInsightsPage } from '@/features/gemini-insights';
import { HelloSarkarPage } from '@/features/hello-sarkar';
import { GovernmentNoticesPage, NoticeDetailPage } from '@/features/government-notices';
import {
  AdminAuditActivityPage,
  AdminDashboardPage,
  AdminGrievanceQueuePage,
  AdminNoticeQueuePage,
  AdminNoticeReviewPage,
  AdminNoticeUploadPage,
  AdminPublicationHistoryPage,
} from '@/features/admin';
import { AuthProvider, LoginPage, ProtectedRoute, useAuth } from '@/features/auth';
import { ADMIN_ROLES, isAdminRole } from '@/types/auth';
import { getStoredAccessToken } from '@/services/apiClient';
import { SIDEBAR_NAV_ITEMS, TOP_NAV_ITEMS } from './navigation';
import { RoutePlaceholder } from './RoutePlaceholder';
import { ROUTES } from './routes';
import { ThemeProvider } from './ThemeProvider';

const MOCK_CURRENT_USER: UserSummary = {
  id: 'guest',
  name: 'WardWise Citizen',
  subtitle: 'Nepal Civic Portal',
  isOnline: false,
};

const MOCK_COMMUNITIES: CommunityShortcut[] = [
  {
    id: 'dhulikhel',
    name: 'Dhulikhel Community',
    to: `${ROUTES.communities}/dhulikhel-community`,
  },
  {
    id: 'kathmandu',
    name: 'Kathmandu Valley Updates',
    to: `${ROUTES.communities}/kathmandu-valley-updates`,
  },
  {
    id: 'ku-students',
    name: 'KU Students Community',
    to: `${ROUTES.communities}/ku-students-community`,
  },
];

const MOCK_LOCAL_PULSE: LocalPulseItem[] = [
  {
    id: 'pulse-1',
    icon: 'campaign',
    title: 'Ward Office open for citizen services (10 AM - 5 PM)',
    meta: 'Municipal Service · Today',
    to: ROUTES.governmentNotices,
  },
  {
    id: 'pulse-2',
    icon: 'water_drop',
    title: 'Ward 4 water distribution scheduled 6–9 AM',
    meta: 'Kavre Ward 4 · Today',
    to: ROUTES.explore,
  },
  {
    id: 'pulse-3',
    icon: 'forum',
    title: 'Community feedback open on civic road maintenance',
    meta: 'Dhulikhel · Active',
    to: ROUTES.communities,
  },
];

function PlaceholderRightSidebar() {
  return (
    <Card as="section" variant="default" padding="md" className="flex flex-col gap-xs">
      <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
        Community Context
      </h2>
      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        Select Home to browse the national feed, composer, events, and suggested communities.
      </p>
    </Card>
  );
}

function ConnectedNoticeDetailPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  return (
    <NoticeDetailPage
      noticeId={id}
      onNavigateBack={() => navigate(-1)}
      onNavigateToNotice={(noticeId) => navigate(`${ROUTES.governmentNotices}/${noticeId}`)}
    />
  );
}

function ConnectedGeminiInsightsPage() {
  const { postId } = useParams<{ postId?: string }>();
  const navigate = useNavigate();
  return <GeminiInsightsPage postId={postId} onNavigateBack={() => navigate(-1)} />;
}

function ConnectedHelloSarkarPage() {
  const { postId } = useParams<{ postId?: string }>();
  const navigate = useNavigate();
  return <HelloSarkarPage postId={postId} onNavigateBack={() => navigate(-1)} />;
}

function ProtectedDashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { searchQuery, setSearchQuery } = useHomeFeed();
  const { unreadCount } = useNotifications();

  const currentUser: UserSummary = useMemo(
    () =>
      user
        ? {
            id: user.id,
            name: user.full_name,
            subtitle: user.municipality
              ? `${user.municipality}${user.ward_number ? ` · Ward ${user.ward_number}` : ''}`
              : user.role,
            avatarUrl: user.avatar_url ?? undefined,
            isOnline: true,
          }
        : MOCK_CURRENT_USER,
    [user],
  );

  const isAdmin = isAdminRole(user?.role);
  const isLiveSession = Boolean(getStoredAccessToken());

  const topNavItems = useMemo(() => {
    if (isAdmin) {
      return [
        { id: 'admin-portal', label: 'Admin Portal', to: ROUTES.admin, icon: 'admin_panel_settings', end: true },
        { id: 'admin-grievances', label: 'Grievance Queue', to: '/admin/grievances', icon: 'report_problem' },
        { id: 'admin-notices', label: 'Notice Queue', to: '/admin/notices', icon: 'fact_check' },
        { id: 'admin-upload', label: 'Upload Notice', to: '/admin/upload', icon: 'upload_file' },
        { id: 'public-notices', label: 'Public Notices', to: ROUTES.governmentNotices, icon: 'campaign' },
        { id: 'notifications', label: 'Notifications', to: ROUTES.notifications, icon: 'notifications', badgeCount: unreadCount },
        { id: 'profile', label: 'Profile', to: ROUTES.profile, icon: 'person' },
      ];
    }
    return TOP_NAV_ITEMS.map((item) =>
      item.id === 'notifications' ? { ...item, badgeCount: unreadCount } : item,
    );
  }, [unreadCount, isAdmin]);

  const sidebarNavItems = useMemo(() => {
    if (isAdmin) {
      return [
        { id: 'admin-portal', label: 'Admin Portal', to: ROUTES.admin, icon: 'dashboard', end: true },
        { id: 'admin-grievances', label: 'Grievance Queue', to: '/admin/grievances', icon: 'report_problem' },
        { id: 'admin-notices', label: 'Notice Queue', to: '/admin/notices', icon: 'fact_check' },
        { id: 'admin-upload', label: 'Upload Notice', to: '/admin/upload', icon: 'upload_file' },
        { id: 'admin-history', label: 'Publication History', to: '/admin/history', icon: 'history' },
        { id: 'admin-audit', label: 'Audit Activity', to: '/admin/audit', icon: 'policy' },
        { id: 'citizen-feed', label: 'Citizen Monitoring', to: ROUTES.home, icon: 'monitoring', end: true },
        { id: 'public-notices', label: 'Public Notices', to: ROUTES.governmentNotices, icon: 'campaign' },
        { id: 'notifications', label: 'Notifications', to: ROUTES.notifications, icon: 'notifications', badgeCount: unreadCount },
      ];
    }
    return SIDEBAR_NAV_ITEMS.map((item) =>
      item.id === 'notifications' ? { ...item, badgeCount: unreadCount } : item,
    );
  }, [unreadCount, isAdmin]);

  const isFeedRoute =
    location.pathname === ROUTES.home || location.pathname === ROUTES.following;
  const isExploreRoute = location.pathname === ROUTES.explore;
  const isCommunityDetailRoute = location.pathname.startsWith(`${ROUTES.communities}/`);
  const isEventsRoute = location.pathname === ROUTES.events;
  const isProfileRoute =
    location.pathname === ROUTES.profile || location.pathname.startsWith(`${ROUTES.profile}/`);
  const isSavedRoute = location.pathname === ROUTES.savedPosts;
  const isNotificationsRoute = location.pathname === ROUTES.notifications;
  const isAdminRoute = location.pathname.startsWith(ROUTES.admin);
  const isPerson3FullWidthRoute =
    isAdminRoute ||
    location.pathname.startsWith(ROUTES.geminiInsights) ||
    location.pathname.startsWith(ROUTES.helloSarkar) ||
    location.pathname.startsWith(ROUTES.governmentNotices);

  const activeRightSidebar = isFeedRoute && !isAdmin ? (
    <ConnectedHomeFeedRightSidebar />
  ) : isExploreRoute ? (
    <ConnectedExploreRightSidebar />
  ) : isCommunityDetailRoute ? (
    <ConnectedCommunityDetailRightSidebar />
  ) : isEventsRoute ? (
    <ConnectedEventsRightSidebar />
  ) : isProfileRoute ? (
    <ConnectedProfileRightSidebar />
  ) : isSavedRoute ? (
    <ConnectedSavedPostsRightSidebar />
  ) : isNotificationsRoute ? (
    <ConnectedNotificationsRightSidebar />
  ) : isPerson3FullWidthRoute || isAdmin ? (
    undefined
  ) : (
    <PlaceholderRightSidebar />
  );

  return (
    <AppLayout
      topNavItems={topNavItems}
      sidebarNavItems={sidebarNavItems}
      currentUser={currentUser}
      homeTo={isAdmin ? ROUTES.admin : ROUTES.home}
      communities={isAdmin || isLiveSession ? undefined : MOCK_COMMUNITIES}
      highlightLink={
        isAdmin
          ? undefined
          : {
              label: 'Gemini Insights',
              to: ROUTES.geminiInsights,
              icon: (
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2C12.4 7.3 16.7 11.6 22 12C16.7 12.4 12.4 16.7 12 22C11.6 16.7 7.3 12.4 2 12C7.3 11.6 11.6 7.3 12 2Z" />
                </svg>
              ),
            }
      }
      localPulse={isAdmin || isLiveSession ? undefined : MOCK_LOCAL_PULSE}
      searchValue={isFeedRoute ? searchQuery : undefined}
      onSearchChange={isFeedRoute ? setSearchQuery : undefined}
      onSearchSubmit={(value) => {
        setSearchQuery(value);
        if (!isFeedRoute) navigate(ROUTES.home);
      }}
      onCreateClick={() => {
        if (isAdmin) {
          navigate('/admin/upload');
          return;
        }
        if (!isFeedRoute) {
          navigate(ROUTES.home);
        }
        window.setTimeout(() => {
          document.getElementById('post-composer-textarea')?.focus();
        }, 60);
      }}
      topNavRightActions={
        <button
          type="button"
          onClick={logout}
          className="px-2.5 py-1.5 rounded-full text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-hover dark:hover:bg-dark-surface-hover transition-colors"
          title="Sign out"
        >
          Sign out
        </button>
      }
      rightSidebar={activeRightSidebar}
    >
      <Outlet />
    </AppLayout>
  );
}

export function AppRoutes() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const currentUser: UserSummary = useMemo(
    () =>
      user
        ? {
            id: user.id,
            name: user.full_name,
            subtitle: user.municipality
              ? `${user.municipality}${user.ward_number ? ` · Ward ${user.ward_number}` : ''}`
              : user.role,
            avatarUrl: user.avatar_url ?? undefined,
            isOnline: true,
          }
        : MOCK_CURRENT_USER,
    [user],
  );

  return (
    <Routes>
      <Route path={ROUTES.login} element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <ProtectedDashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path={ROUTES.home}
          element={
            <HomeFeedPage
              currentUser={currentUser}
              initialTab="for-you"
              isAdmin={isAdminRole(user?.role)}
            />
          }
        />
        <Route
          path={ROUTES.following}
          element={<HomeFeedPage currentUser={currentUser} initialTab="following" />}
        />
        <Route
          path={ROUTES.explore}
          element={<ExplorePage currentUser={currentUser} />}
        />
        <Route path={ROUTES.communities} element={<CommunitiesPage />} />
        <Route
          path={ROUTES.communityDetail}
          element={<CommunityDetailPage currentUser={currentUser} />}
        />
        <Route path={ROUTES.notifications} element={<NotificationsPage />} />
        <Route
          path={ROUTES.profile}
          element={<ProfilePage currentUser={currentUser} />}
        />
        <Route
          path={ROUTES.userProfile}
          element={<ProfilePage currentUser={currentUser} />}
        />
        <Route
          path={ROUTES.savedPosts}
          element={<SavedPostsPage currentUser={currentUser} />}
        />
        <Route
          path={ROUTES.events}
          element={<EventsPage currentUser={currentUser} />}
        />
        <Route
          path={`${ROUTES.geminiInsights}/:postId?`}
          element={<ConnectedGeminiInsightsPage />}
        />
        <Route
          path={`${ROUTES.helloSarkar}/:postId?`}
          element={<ConnectedHelloSarkarPage />}
        />
        <Route
          path={ROUTES.governmentNotices}
          element={
            <GovernmentNoticesPage
              onSelectNotice={(id) => navigate(`${ROUTES.governmentNotices}/${id}`)}
              onNavigateBack={() => navigate(-1)}
            />
          }
        />
        <Route
          path={ROUTES.noticeDetail}
          element={<ConnectedNoticeDetailPage />}
        />
        <Route
          path={ROUTES.admin}
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/grievances"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminGrievanceQueuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/notices"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminNoticeQueuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/upload"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminNoticeUploadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/notices/:draftId"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminNoticeReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/history"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminPublicationHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <AdminAuditActivityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={
            <RoutePlaceholder
              title="Page Not Found"
              ownerNote="The requested route does not exist."
            />
          }
        />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
        <HomeFeedProvider>
          <CommunitiesProvider>
            <ExploreProvider>
              <EventsProvider>
                <ProfileProvider>
                  <SavedPostsProvider>
                    <NotificationsProvider>
                      <AppRoutes />
                    </NotificationsProvider>
                  </SavedPostsProvider>
                </ProfileProvider>
              </EventsProvider>
            </ExploreProvider>
          </CommunitiesProvider>
        </HomeFeedProvider>
      </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;



