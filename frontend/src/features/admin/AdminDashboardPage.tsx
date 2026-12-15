import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card } from '@/components/common';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { listNoticeDrafts, listPublishedNotices } from './adminApi';
import { AdminLayout } from './components/AdminLayout';

interface OfficialGrievance {
  id: string;
  title: string;
  description: string;
  category: string;
  ward_number?: number | null;
  status: string;
  status_notes?: string | null;
  attachments?: string[];
  created_at: string;
}

export function AdminDashboardPage() {
  const [stats, setStats] = useState<{
    totalDrafts: number;
    pendingReview: number;
    approvedDrafts: number;
    publishedCount: number;
  } | null>(null);
  const [grievances, setGrievances] = useState<OfficialGrievance[]>([]);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredAccessToken()) return;
    let cancelled = false;
    void Promise.all([
      listNoticeDrafts({ limit: 100 }),
      listPublishedNotices({ limit: 100 }),
      apiClient.get<OfficialGrievance[]>('/hello-sarkar/admin/queue').catch(() => []),
    ])
      .then(([draftsRes, pubList, grievanceRows]) => {
        if (cancelled) return;
        const items = draftsRes.items ?? [];
        setStats({
          totalDrafts: draftsRes.total ?? items.length,
          pendingReview: items.filter((d) => d.status === 'in_review').length,
          approvedDrafts: items.filter((d) => d.status === 'approved').length,
          publishedCount: pubList.length,
        });
        setGrievances(grievanceRows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpdateGrievanceStatus = async (
    grievanceId: string,
    nextStatus: 'under_review' | 'in_progress' | 'resolved' | 'ready' | 'closed',
  ) => {
    setUpdatingId(grievanceId);
    try {
      const updated = await apiClient.patch<OfficialGrievance>(
        `/hello-sarkar/admin/${encodeURIComponent(grievanceId)}/status`,
        {
          status: nextStatus,
          status_notes: noteInputs[grievanceId] || undefined,
        },
      );
      setGrievances((prev) => prev.map((g) => (g.id === grievanceId ? updated : g)));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <Card className="p-6 border border-[#E5E0D0] bg-white">
          <h1 className="text-2xl font-bold text-[#1E3D33]">Administrative Overview</h1>
          <p className="mt-2 text-sm text-[#5A6B64]">
            Manage official government notice uploads, review AI-extracted drafts, and publish
            verified notices to the citizen feed.
          </p>
          {stats && (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-3">
                <p className="text-xs text-[#5A6B64]">Total Drafts</p>
                <p className="text-xl font-bold text-[#1E3D33]">{stats.totalDrafts}</p>
              </div>
              <div className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-3">
                <p className="text-xs text-[#5A6B64]">Pending Review</p>
                <p className="text-xl font-bold text-[#1E3D33]">{stats.pendingReview}</p>
              </div>
              <div className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-3">
                <p className="text-xs text-[#5A6B64]">Ready to Publish</p>
                <p className="text-xl font-bold text-[#1E3D33]">{stats.approvedDrafts}</p>
              </div>
              <div className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-3">
                <p className="text-xs text-[#5A6B64]">Published Notices</p>
                <p className="text-xl font-bold text-[#1E3D33]">{stats.publishedCount}</p>
              </div>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/admin/notices">
              <Button type="button" variant="primary">
                Open Notice Queue
              </Button>
            </Link>
            <Link to="/admin/upload">
              <Button type="button" variant="secondary">
                Upload New Notice
              </Button>
            </Link>
            <Link to="/admin/history">
              <Button type="button" variant="secondary">
                Publication History
              </Button>
            </Link>
            <Link to="/admin/audit">
              <Button type="button" variant="secondary">
                Audit Activity
              </Button>
            </Link>
          </div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4 border border-[#E5E0D0] bg-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
              Notice Queue
            </p>
            <p className="mt-1 text-sm text-[#1E3D33]">
              Review, edit metadata, and approve or reject scanned notice drafts.
            </p>
            <Link
              to="/admin/notices"
              className="mt-3 inline-block text-xs font-semibold text-[#1E3D33] hover:underline"
            >
              Go to queue &rarr;
            </Link>
          </Card>

          <Card className="p-4 border border-[#E5E0D0] bg-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
              Document Ingestion
            </p>
            <p className="mt-1 text-sm text-[#1E3D33]">
              Upload PDFs and images to trigger persistent background OCR jobs.
            </p>
            <Link
              to="/admin/upload"
              className="mt-3 inline-block text-xs font-semibold text-[#1E3D33] hover:underline"
            >
              Upload notice &rarr;
            </Link>
          </Card>

          <Card className="p-4 border border-[#E5E0D0] bg-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
              Publication History
            </p>
            <p className="mt-1 text-sm text-[#1E3D33]">
              Inspect officially published municipal notices and feed post linkages.
            </p>
            <Link
              to="/admin/history"
              className="mt-3 inline-block text-xs font-semibold text-[#1E3D33] hover:underline"
            >
              View history &rarr;
            </Link>
          </Card>

          <Card className="p-4 border border-[#E5E0D0] bg-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
              Audit Trail
            </p>
            <p className="mt-1 text-sm text-[#1E3D33]">
              Inspect immutable audit records for any notice across its lifecycle.
            </p>
            <Link
              to="/admin/audit"
              className="mt-3 inline-block text-xs font-semibold text-[#1E3D33] hover:underline"
            >
              View audit log &rarr;
            </Link>
          </Card>
        </div>

        <Card className="p-6 border border-[#E5E0D0] bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1E3D33]">
                Citizen Submissions &amp; Grievance Monitoring
              </h2>
              <p className="text-xs text-[#5A6B64]">
                Review citizen-submitted reports and update their official status.
              </p>
            </div>
            <Link to="/admin/grievances">
              <Button type="button" variant="primary" size="sm">
                Open Grievance Queue &rarr;
              </Button>
            </Link>
          </div>
          {grievances.length === 0 ? (
            <p className="text-sm text-[#5A6B64]">
              No citizen grievances submitted in your scope yet.
            </p>
          ) : (
            <div className="space-y-4">
              {grievances.map((g) => (
                <div
                  key={g.id}
                  className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[#1E3D33]">{g.title}</p>
                      <p className="text-xs text-[#5A6B64]">
                        {g.category} {g.ward_number ? `· Ward ${g.ward_number}` : ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#1E3D33]/10 px-2.5 py-0.5 text-xs font-semibold text-[#1E3D33]">
                      {g.status}
                    </span>
                  </div>
                  <p className="text-sm text-[#1E3D33]">{g.description}</p>
                  {g.attachments && g.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {g.attachments.map((url) => (
                        <img
                          key={url}
                          src={url}
                          alt="Citizen submission evidence"
                          className="h-24 w-32 rounded object-cover border border-[#E5E0D0]"
                        />
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add official response note..."
                      value={noteInputs[g.id] ?? g.status_notes ?? ''}
                      onChange={(e) =>
                        setNoteInputs((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[200px] rounded border border-[#E5E0D0] bg-white px-3 py-1.5 text-xs text-[#1E3D33]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={updatingId === g.id}
                      onClick={() => void handleUpdateGrievanceStatus(g.id, 'under_review')}
                    >
                      Mark Under Review
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={updatingId === g.id}
                      onClick={() => void handleUpdateGrievanceStatus(g.id, 'resolved')}
                    >
                      Mark Resolved
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}
