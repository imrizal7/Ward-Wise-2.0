import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HelloSarkarPage } from '@/features/hello-sarkar';
import { AdminGrievanceQueuePage } from '@/features/admin';
import * as adminApi from '@/features/admin/adminApi';
import { apiClient } from '@/services/apiClient';
import { useAuth } from '@/features/auth';

vi.mock('@/features/auth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
  getStoredAccessToken: vi.fn(() => 'mock-access-token'),
  apiRequest: vi.fn(),
  getApiBaseUrl: vi.fn(() => 'http://localhost:8000/api/v1'),
}));

const mockedUseAuth = vi.mocked(useAuth);
const mockedApiClient = vi.mocked(apiClient);

describe('Hello Sarkar Internal Grievance Management (Option A)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Citizen Experience (HelloSarkarPage)', () => {
    it('submits a new grievance with required fields and loads into My Grievances', async () => {
      mockedUseAuth.mockReturnValue({
        user: {
          id: 'c1',
          email: 'ramesh@example.com',
          username: 'ramesh_adhikari',
          full_name: 'Ramesh Adhikari',
          role: 'citizen',
          is_active: true,
          is_verified: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        logout: vi.fn(),
        refreshUser: vi.fn(),
        error: null,
        clearError: vi.fn(),
      });

      // Mock initial my-grievances list
      mockedApiClient.get.mockResolvedValue([]);

      // Mock grievance submission response
      const createdGrievance = {
        id: 'g-123',
        reference_number: 'HS-2026-0001',
        title: 'Road repair required at Ward 4 chowk',
        description: 'Large potholes making travel hazardous for motorbikes and school buses.',
        category: 'Roads & Public Infrastructure',
        authority: 'Dhulikhel Municipality Ward No. 4 Office',
        ward_number: 4,
        status: 'submitted',
        attachments: [],
        created_at: '2026-12-14T10:00:00Z',
      };
      mockedApiClient.post.mockResolvedValue(createdGrievance);

      render(
        <MemoryRouter initialEntries={['/hello-sarkar']}>
          <Routes>
            <Route path="/hello-sarkar" element={<HelloSarkarPage />} />
          </Routes>
        </MemoryRouter>,
      );

      // Verify Header & Direct Redressal Notice
      expect(screen.getByText('Hello Sarkar — Internal Civic Grievance System')).toBeInTheDocument();
      expect(screen.getByText(/Direct Ward & Municipal Redressal/i)).toBeInTheDocument();

      // Fill in required fields
      const titleInput = screen.getByPlaceholderText(/Chronic water leakage flooding lane/i);
      fireEvent.change(titleInput, { target: { value: 'Road repair required at Ward 4 chowk' } });

      const descInput = screen.getByPlaceholderText(/Describe the issue in detail/i);
      fireEvent.change(descInput, {
        target: {
          value: 'Large potholes making travel hazardous for motorbikes and school buses.',
        },
      });

      // Confirm accuracy checkbox
      const consentCheck = screen.getByRole('checkbox');
      fireEvent.click(consentCheck);

      // Submit grievance
      const submitBtn = screen.getByRole('button', { name: /Submit Grievance to WardWise/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockedApiClient.post).toHaveBeenCalledWith(
          '/hello-sarkar',
          expect.objectContaining({
            title: 'Road repair required at Ward 4 chowk',
            ward_number: 4,
          }),
        );
      });

      // Verify success banner and transition to My Grievances
      await waitFor(() => {
        expect(screen.getByText(/Grievance Submitted Successfully!/i)).toBeInTheDocument();
        expect(screen.getAllByText('HS-2026-0001').length).toBeGreaterThanOrEqual(1);
      });
    });

    it('renders citizen My Grievances and opens details modal with official response', async () => {
      mockedUseAuth.mockReturnValue({
        user: {
          id: 'c1',
          email: 'ramesh@example.com',
          username: 'ramesh_adhikari',
          full_name: 'Ramesh Adhikari',
          role: 'citizen',
          is_active: true,
          is_verified: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        logout: vi.fn(),
        refreshUser: vi.fn(),
        error: null,
        clearError: vi.fn(),
      });

      const existingGrievances = [
        {
          id: 'g-999',
          reference_number: 'HS-2026-0999',
          title: 'Damaged culvert near Ward 4 health post',
          description: 'Monsoon flooding overflowed the street.',
          category: 'Roads & Public Infrastructure',
          authority: 'Dhulikhel Municipality Ward No. 4 Office',
          ward_number: 4,
          status: 'resolved',
          status_notes: 'Culvert drainage unblocked and reinforced.',
          attachments: ['http://localhost:8000/uploads/culvert.png'],
          created_at: '2026-12-14T08:00:00Z',
        },
      ];
      mockedApiClient.get.mockImplementation((url: string) => {
        if (url === '/hello-sarkar') return Promise.resolve(existingGrievances);
        if (url.includes('/events')) {
          return Promise.resolve([
            {
              id: 'ev-1',
              grievance_id: 'g-999',
              actor_id: 'w4-official',
              action: 'grievance.status_resolved',
              metadata_json: { notes: 'Culvert drainage unblocked and reinforced.' },
              created_at: '2026-12-14T09:00:00Z',
            },
          ]);
        }
        return Promise.resolve([]);
      });

      render(
        <MemoryRouter initialEntries={['/hello-sarkar']}>
          <Routes>
            <Route path="/hello-sarkar" element={<HelloSarkarPage />} />
          </Routes>
        </MemoryRouter>,
      );

      // Switch to My Grievances Tab
      const myGrievancesTab = screen.getByRole('button', { name: /My Grievances/i });
      fireEvent.click(myGrievancesTab);

      await waitFor(() => {
        expect(screen.getByText('HS-2026-0999')).toBeInTheDocument();
        expect(screen.getByText('Culvert drainage unblocked and reinforced.')).toBeInTheDocument();
      });

      // Click "View Details & History"
      const viewDetailsBtn = screen.getByRole('button', { name: /View Details & History/i });
      fireEvent.click(viewDetailsBtn);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Official Ward Administration Response')).toBeInTheDocument();
      });
    });
  });

  describe('Ward Official Grievance Management (AdminGrievanceQueuePage)', () => {
    it('allows Ward Official to inspect grievance and commit status update with response note', async () => {
      mockedUseAuth.mockReturnValue({
        user: {
          id: 'official-4',
          email: 'ward4@dhulikhel.gov.np',
          username: 'ward4_official',
          full_name: 'Ward 4 Official',
          role: 'ward_official',
          ward_number: 4,
          is_active: true,
          is_verified: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        logout: vi.fn(),
        refreshUser: vi.fn(),
        error: null,
        clearError: vi.fn(),
      });

      const queueItem: adminApi.OfficialGrievanceItem = {
        id: 'g-777',
        reference_number: 'HS-2026-0777',
        title: 'Broken street lamps in Ward 4 ward area',
        description: 'Dark streets at night affecting pedestrian safety.',
        category: 'Electricity & Lighting',
        authority: 'Ward 4 Office',
        ward_number: 4,
        status: 'submitted',
        citizen_name: 'Ramesh Adhikari',
        attachments: ['http://localhost:8000/uploads/streetlamp.png'],
        created_at: '2026-12-14T09:30:00Z',
      };

      const stats: adminApi.GrievanceStats = {
        total_count: 5,
        submitted_count: 2,
        under_review_count: 1,
        in_progress_count: 1,
        resolved_count: 1,
        rejected_count: 0,
        ward_filter: 4,
        by_ward: { 4: 5 },
      };

      vi.spyOn(adminApi, 'listOfficialGrievanceQueue').mockResolvedValue([queueItem]);
      vi.spyOn(adminApi, 'getGrievanceStats').mockResolvedValue(stats);
      vi.spyOn(adminApi, 'getGrievanceEvents').mockResolvedValue([
        {
          id: 'ev-sub',
          grievance_id: 'g-777',
          actor_id: 'c1',
          action: 'grievance.submitted',
          created_at: '2026-12-14T09:30:00Z',
        },
      ]);
      const updateSpy = vi.spyOn(adminApi, 'reviewGrievanceStatus').mockResolvedValue({
        ...queueItem,
        status: 'in_progress',
        status_notes: 'Electrician squad dispatched for replacement.',
      });

      render(
        <MemoryRouter initialEntries={['/admin/grievances']}>
          <Routes>
            <Route path="/admin/grievances" element={<AdminGrievanceQueuePage />} />
          </Routes>
        </MemoryRouter>,
      );

      // Verify scope banner
      await waitFor(() => {
        expect(screen.getByText(/Ward Official Scope · Ward 4/i)).toBeInTheDocument();
        expect(screen.getByText('HS-2026-0777')).toBeInTheDocument();
        expect(screen.getByText('Broken street lamps in Ward 4 ward area')).toBeInTheDocument();
      });

      // Click Inspect & Respond
      const inspectBtn = screen.getByRole('button', { name: /Inspect & Respond/i });
      fireEvent.click(inspectBtn);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Official Response & Status Redressal')).toBeInTheDocument();
      });

      // Change status to in_progress and add notes
      const statusSelect = screen.getByRole('combobox');
      fireEvent.change(statusSelect, { target: { value: 'in_progress' } });

      const notesTextarea = screen.getByPlaceholderText(/Detail the field actions taken/i);
      fireEvent.change(notesTextarea, {
        target: { value: 'Electrician squad dispatched for replacement.' },
      });

      // Commit status
      const commitBtn = screen.getByRole('button', { name: /Commit Status & Notify Citizen/i });
      fireEvent.click(commitBtn);

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'g-777',
          'in_progress',
          'Electrician squad dispatched for replacement.',
        );
        expect(
          screen.getByText(/Status updated and notification dispatched to citizen successfully/i),
        ).toBeInTheDocument();
      });
    });
  });
});
