import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/app/App';
import { ThemeProvider } from '@/app/ThemeProvider';
import { AuthProvider } from '@/features/auth';
import { CommunitiesProvider } from '@/features/communities';
import { EventsProvider } from '@/features/events';
import { ExploreProvider } from '@/features/explore';
import { HomeFeedProvider } from '@/features/home-feed';
import { NotificationsProvider } from '@/features/notifications';
import { ProfileProvider } from '@/features/profile';
import { SavedPostsProvider } from '@/features/saved-posts';

function renderIntegratedApp(initialPath = '/') {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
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
        </MemoryRouter>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe('WardWise Frontend Integration', () => {
  it('navigates between Home, Communities, Community Detail, Explore, and Events', async () => {
    renderIntegratedApp('/');

    // Home Feed
    expect(await screen.findByText('Ramesh Adhikari')).toBeInTheDocument();
    expect(screen.getByLabelText('Next Events')).toBeInTheDocument();

    // Navigate to Communities Discovery via TopNav
    const communitiesNav = screen.getAllByRole('link', { name: 'Communities' })[0];
    fireEvent.click(communitiesNav);
    expect(await screen.findByRole('heading', { name: 'Discover Communities' })).toBeInTheDocument();

    // Navigate to Community Detail via card link
    const communityCard = (await screen.findByText('Pokhara & Phewa Conservation')).closest('article')!;
    const detailLink = within(communityCard).getByText('Pokhara & Phewa Conservation');
    fireEvent.click(detailLink);
    expect(
      await screen.findByRole('heading', { name: 'Pokhara & Phewa Conservation' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('About this community')).toBeInTheDocument();

    // Navigate to Explore
    const exploreNav = screen.getAllByRole('link', { name: 'Explore' })[0];
    fireEvent.click(exploreNav);
    expect(await screen.findByRole('heading', { name: 'Explore Nepal' })).toBeInTheDocument();
    expect(screen.getByLabelText('Browse by location')).toBeInTheDocument();

    // Navigate to Events
    const eventsNav = screen.getAllByRole('link', { name: 'Events' })[0];
    fireEvent.click(eventsNav);
    expect(
      await screen.findByRole('heading', { name: 'Local & Community Events' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Your upcoming events')).toBeInTheDocument();

    // Verify excluded features are absent
    expect(screen.queryByText('Marketplace')).not.toBeInTheDocument();
    expect(screen.queryByText('Stories')).not.toBeInTheDocument();
  });

  it('preserves Profile (/profile/:id), Saved Posts (/saved), and Notifications (/notifications) routes', async () => {
    const { unmount } = renderIntegratedApp('/profile/user-ramesh');
    expect(await screen.findByRole('heading', { name: 'Ramesh Adhikari' })).toBeInTheDocument();
    unmount();

    const savedRender = renderIntegratedApp('/saved');
    expect(await screen.findByRole('heading', { name: 'Saved Posts' })).toBeInTheDocument();
    savedRender.unmount();

    renderIntegratedApp('/notifications');
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('resolves legacy Person 1 community slug aliases to Community Detail', async () => {
    renderIntegratedApp('/communities/dhulikhel');
    expect(await screen.findByRole('heading', { name: 'Dhulikhel Community' })).toBeInTheDocument();
  });

  it('renders Person 3 integrated routes: Public Notices, Notice Detail, Gemini Insights, and Hello Sarkar', async () => {
    const noticesRender = renderIntegratedApp('/notices');
    expect(await screen.findByText('Public Government Notices')).toBeInTheDocument();
    // Navigate to notice detail by clicking on a notice title
    const noticeHeading = await screen.findByText(/Urgent Pipeline Replacement/);
    fireEvent.click(noticeHeading);
    expect((await screen.findAllByText(/KMC-W4-2083\/09-012/))[0]).toBeInTheDocument();
    noticesRender.unmount();

    const geminiRender = renderIntegratedApp('/gemini-insights/post-test-101');
    expect(await screen.findByText(/post #post-test-101/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gemini Insights' })).toBeInTheDocument();
    geminiRender.unmount();

    const helloSarkarRender = renderIntegratedApp('/hello-sarkar/post-test-101');
    expect(await screen.findByText(/community post #post-test-101/)).toBeInTheDocument();
    expect(screen.getByText('Prepare Grievance for Hello Sarkar')).toBeInTheDocument();
    helloSarkarRender.unmount();
  });
});
