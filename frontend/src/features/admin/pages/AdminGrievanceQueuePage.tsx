import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, ImageLightbox } from '@/components/common';
import { useAuth } from '@/features/auth';
import {
  listOfficialGrievanceQueue,
  getGrievanceStats,
  reviewGrievanceStatus,
  getGrievanceEvents,
  OfficialGrievanceItem,
  OfficialGrievanceEvent,
  GrievanceStats,
} from '../adminApi';
import { AdminLayout } from '../components/AdminLayout';

export function AdminGrievanceQueuePage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin' || user?.role === 'municipality_admin';
  const assignedWard = user?.ward_number ?? undefined;

  const [stats, setStats] = useState<GrievanceStats | null>(null);
  const [grievances, setGrievances] = useState<OfficialGrievanceItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedWard, setSelectedWard] = useState<number | undefined>(
    isSuperAdmin ? undefined : assignedWard,
  );

  // Inspection & Response Modal state
  const [selectedGrievance, setSelectedGrievance] = useState<OfficialGrievanceItem | null>(null);
  const [activeLightboxUrl, setActiveLightboxUrl] = useState<string | null>(null);
  const [modalStatus, setModalStatus] = useState<string>('under_review');
  const [modalNotes, setModalNotes] = useState<string>('');
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);
  const [historyEvents, setHistoryEvents] = useState<OfficialGrievanceEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const effectiveWard = isSuperAdmin ? selectedWard : assignedWard;
      const [queueData, statsData] = await Promise.all([
        listOfficialGrievanceQueue({
          status: statusFilter || undefined,
          ward_number: effectiveWard,
          q: searchQuery.trim() || undefined,
        }),
        getGrievanceStats(effectiveWard),
      ]);
      setGrievances(queueData);
      setStats(statsData);
    } catch {
      // Graceful fallback
    } finally {
      setIsLoading(false);
    }
  }, [assignedWard, isSuperAdmin, searchQuery, selectedWard, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadData();
  };

  const handleOpenInspectModal = async (g: OfficialGrievanceItem) => {
    setSelectedGrievance(g);
    setModalStatus(g.status || 'under_review');
    setModalNotes(g.status_notes || '');
    setUpdateError(null);
    setUpdateSuccess(null);
    setHistoryEvents([]);
    setIsLoadingEvents(true);

    try {
      const events = await getGrievanceEvents(g.id);
      setHistoryEvents(events);
    } catch {
      setHistoryEvents([]);
    } finally {
      setIsLoadingEvents(false);
    }
  };

  const handleSaveStatusUpdate = async () => {
    if (!selectedGrievance) return;
    setIsUpdating(true);
    setUpdateError(null);
    setUpdateSuccess(null);

    try {
      const updated = await reviewGrievanceStatus(
        selectedGrievance.id,
        modalStatus,
        modalNotes.trim() || undefined,
      );
      setSelectedGrievance(updated);
      setUpdateSuccess('Status updated and notification dispatched to citizen successfully.');
      // Refresh list
      setGrievances((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      // Refresh stats
      const effectiveWard = isSuperAdmin ? selectedWard : assignedWard;
      const newStats = await getGrievanceStats(effectiveWard);
      setStats(newStats);
      // Refresh history events
      const newEvents = await getGrievanceEvents(updated.id);
      setHistoryEvents(newEvents);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to update grievance status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'resolved' || s === 'closed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          Resolved
        </span>
      );
    }
    if (s === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
          In Progress
        </span>
      );
    }
    if (s === 'under_review' || s === 'ready') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900 border border-blue-200">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
          Under Review
        </span>
      );
    }
    if (s === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
          Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 border border-slate-300">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
        Submitted
      </span>
    );
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header and Scope Banner */}
        <Card className="p-6 border border-[#E5E0D0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#1E3D33]">
                Citizen Grievance Management
              </h1>
              <p className="mt-1 text-sm text-[#5A6B64]">
                Direct civic grievances submitted by citizens under Hello Sarkar internal workflow.
              </p>
            </div>
            <div className="rounded-lg bg-[#FCFAF2] border border-[#E5E0D0] px-3 py-2 text-xs text-[#1E3D33]">
              <span className="font-semibold block">Active Jurisdiction:</span>
              <span>
                {isSuperAdmin
                  ? selectedWard !== undefined
                    ? `Municipal Oversight · Filtered to Ward ${selectedWard}`
                    : 'Municipal Oversight · All Wards'
                  : `Ward Official Scope · Ward ${assignedWard ?? 'Assigned'}`}
              </span>
            </div>
          </div>

          {/* Aggregated Metric Cards */}
          {stats && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-lg border border-[#E5E0D0] bg-[#FCFAF2] p-3 text-center">
                <p className="text-xs text-[#5A6B64]">Total</p>
                <p className="text-2xl font-bold text-[#1E3D33]">{stats.total_count}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-600">Submitted</p>
                <p className="text-2xl font-bold text-slate-800">{stats.submitted_count}</p>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-center">
                <p className="text-xs text-blue-700">Under Review</p>
                <p className="text-2xl font-bold text-blue-900">{stats.under_review_count}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center">
                <p className="text-xs text-amber-700">In Progress</p>
                <p className="text-2xl font-bold text-amber-900">{stats.in_progress_count}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center">
                <p className="text-xs text-emerald-700">Resolved</p>
                <p className="text-2xl font-bold text-emerald-900">{stats.resolved_count}</p>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-center">
                <p className="text-xs text-rose-700">Rejected</p>
                <p className="text-2xl font-bold text-rose-900">{stats.rejected_count}</p>
              </div>
            </div>
          )}
        </Card>

        {/* Filter and Search Bar */}
        <Card className="p-4 border border-[#E5E0D0] bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Status Filter Tabs */}
            <div className="flex flex-wrap gap-1">
              {[
                { label: 'All', value: '' },
                { label: 'Submitted', value: 'submitted' },
                { label: 'Under Review', value: 'under_review' },
                { label: 'In Progress', value: 'in_progress' },
                { label: 'Resolved', value: 'resolved' },
                { label: 'Rejected', value: 'rejected' },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === tab.value
                      ? 'bg-[#1E3D33] text-white'
                      : 'bg-[#FCFAF2] text-[#1E3D33] hover:bg-[#E5E0D0]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Ward Selector (Super Admin Only) */}
            {isSuperAdmin && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#5A6B64]">Filter Ward:</span>
                <select
                  value={selectedWard ?? ''}
                  onChange={(e) =>
                    setSelectedWard(e.target.value ? Number(e.target.value) : undefined)
                  }
                  className="rounded-lg border border-[#E5E0D0] bg-white px-2.5 py-1 text-xs text-[#1E3D33] focus:outline-none focus:ring-1 focus:ring-[#1E3D33]"
                >
                  <option value="">All Wards</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((w) => (
                    <option key={w} value={w}>
                      Ward {w}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <input
              type="text"
              placeholder="Search by title, description, reference number, or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 rounded-lg border border-[#E5E0D0] bg-white px-3 py-2 text-sm text-[#1E3D33] focus:outline-none focus:ring-2 focus:ring-[#1E3D33]"
            />
            <Button type="submit" variant="primary" size="sm">
              Search
            </Button>
            {searchQuery && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  void loadData();
                }}
              >
                Clear
              </Button>
            )}
          </form>
        </Card>

        {/* Grievance Queue Table / List */}
        <Card className="border border-[#E5E0D0] bg-white overflow-hidden">
          <div className="p-4 border-b border-[#E5E0D0] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E3D33]">
              Grievance Submissions ({grievances.length})
            </h2>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadData()}
              disabled={isLoading}
            >
              Refresh Queue
            </Button>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-sm text-[#5A6B64]">
              Loading grievance queue...
            </div>
          ) : grievances.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#5A6B64]">
              No grievances found matching the current criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FCFAF2] text-[#5A6B64] font-semibold border-b border-[#E5E0D0]">
                  <tr>
                    <th className="py-3 px-4">Reference #</th>
                    <th className="py-3 px-4">Title &amp; Citizen</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Ward</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Submitted Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D0]">
                  {grievances.map((g) => (
                    <tr key={g.id} className="hover:bg-[#FCFAF2]/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#1E3D33]">
                        {g.reference_number || `HS-${g.id.slice(0, 8).toUpperCase()}`}
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <p className="font-semibold text-[#1E3D33] truncate" title={g.title}>
                          {g.title}
                        </p>
                        <p className="text-[11px] text-[#5A6B64] flex items-center gap-1 mt-0.5">
                          <span className="material-symbols-outlined text-[13px]">person</span>
                          <span>{g.citizen_name || 'Citizen'}</span>
                          {g.attachments && g.attachments.length > 0 && (
                            <span className="ml-1 inline-flex items-center text-amber-700 bg-amber-50 px-1 rounded border border-amber-200">
                              <span className="material-symbols-outlined text-[12px] mr-0.5">
                                image
                              </span>
                              Photo
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#5A6B64]">{g.category}</td>
                      <td className="py-3 px-4 font-medium text-[#1E3D33]">
                        {g.ward_number ? `Ward ${g.ward_number}` : 'Municipal'}
                      </td>
                      <td className="py-3 px-4">{getStatusBadge(g.status)}</td>
                      <td className="py-3 px-4 text-[#5A6B64]">
                        {new Date(g.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => void handleOpenInspectModal(g)}
                        >
                          Inspect &amp; Respond
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Inspect & Official Response Modal */}
      {selectedGrievance && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
        >
          <div className="bg-white border border-[#E5E0D0] rounded-xl shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#E5E0D0] pb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold bg-[#FCFAF2] px-2 py-0.5 rounded border border-[#E5E0D0] text-[#1E3D33]">
                    {selectedGrievance.reference_number ||
                      `HS-${selectedGrievance.id.slice(0, 8).toUpperCase()}`}
                  </span>
                  {getStatusBadge(selectedGrievance.status)}
                </div>
                <h3 className="text-lg font-bold text-[#1E3D33]">{selectedGrievance.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGrievance(null)}
                className="w-8 h-8 rounded-full hover:bg-[#FCFAF2] flex items-center justify-center text-[#5A6B64]"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Notification & Error Banners */}
            {updateSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                {updateSuccess}
              </div>
            )}
            {updateError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {updateError}
              </div>
            )}

            {/* Metadata Overview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-[#FCFAF2] border border-[#E5E0D0] text-xs">
              <div>
                <span className="text-[#5A6B64] block">Citizen:</span>
                <span className="font-semibold text-[#1E3D33]">
                  {selectedGrievance.citizen_name || 'Citizen'}
                </span>
              </div>
              <div>
                <span className="text-[#5A6B64] block">Ward Jurisdiction:</span>
                <span className="font-semibold text-[#1E3D33]">
                  {selectedGrievance.ward_number ? `Ward ${selectedGrievance.ward_number}` : 'Municipal'}
                </span>
              </div>
              <div>
                <span className="text-[#5A6B64] block">Category:</span>
                <span className="font-semibold text-[#1E3D33]">
                  {selectedGrievance.category}
                </span>
              </div>
              <div>
                <span className="text-[#5A6B64] block">Target Office:</span>
                <span className="font-semibold text-[#1E3D33] truncate block" title={selectedGrievance.authority}>
                  {selectedGrievance.authority}
                </span>
              </div>
            </div>

            {/* Grievance Description */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6B64] mb-1">
                Citizen Grievance Description
              </h4>
              <div className="p-3 rounded-lg bg-[#FCFAF2] border border-[#E5E0D0] text-sm text-[#1E3D33] leading-relaxed whitespace-pre-wrap">
                {selectedGrievance.description}
              </div>
            </div>

            {/* Attached Photo Evidence */}
            {selectedGrievance.attachments && selectedGrievance.attachments.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6B64] mb-1">
                  Submitted Photo Evidence ({selectedGrievance.attachments.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedGrievance.attachments.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveLightboxUrl(url)}
                      className="group relative block text-left focus:outline-none focus:ring-2 focus:ring-[#1E3D33] rounded-lg"
                    >
                      <img
                        src={url}
                        alt="Citizen evidence"
                        className="h-28 w-40 object-cover rounded-lg border border-[#E5E0D0] group-hover:opacity-90"
                      />
                      <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">zoom_in</span>
                        Enlarge
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Official Response & Status Update Form */}
            <div className="p-4 rounded-xl border border-[#1E3D33]/20 bg-[#1E3D33]/5 space-y-3">
              <h4 className="text-sm font-bold text-[#1E3D33] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px]">gavel</span>
                Official Response &amp; Status Redressal
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#1E3D33]">Update Status:</span>
                  <select
                    value={modalStatus}
                    onChange={(e) => setModalStatus(e.target.value)}
                    className="rounded-lg border border-[#E5E0D0] bg-white px-3 py-1.5 text-xs text-[#1E3D33] focus:outline-none focus:ring-1 focus:ring-[#1E3D33]"
                  >
                    <option value="submitted">Submitted (Pending Triage)</option>
                    <option value="under_review">Under Review</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#1E3D33]">
                  Official Ward Administration Note / Resolution Details:
                </span>
                <textarea
                  rows={3}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="Detail the field actions taken, dispatch orders, or explanation provided to the citizen..."
                  className="rounded-lg border border-[#E5E0D0] bg-white p-2.5 text-xs text-[#1E3D33] focus:outline-none focus:ring-1 focus:ring-[#1E3D33]"
                />
              </label>

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isUpdating}
                  onClick={handleSaveStatusUpdate}
                >
                  {isUpdating ? 'Saving Update...' : 'Commit Status & Notify Citizen'}
                </Button>
              </div>
            </div>

            {/* Status History & Audit Log */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6B64] mb-2">
                Status History &amp; Audit Trail
              </h4>
              {isLoadingEvents ? (
                <p className="text-xs text-[#5A6B64]">Loading audit history...</p>
              ) : historyEvents.length === 0 ? (
                <p className="text-xs text-[#5A6B64]">No transitions logged yet.</p>
              ) : (
                <ol className="relative border-l border-[#E5E0D0] ml-2 space-y-3">
                  {historyEvents.map((ev: OfficialGrievanceEvent) => (
                    <li key={ev.id} className="ml-4">
                      <span className="absolute -left-1.5 mt-1 w-3 h-3 rounded-full border border-white bg-[#1E3D33]" />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1E3D33] capitalize">
                          {ev.action.replace('grievance.', '').replace('_', ' ')}
                        </p>
                        <time className="text-[10px] text-[#5A6B64]">
                          {new Date(ev.created_at).toLocaleString()}
                        </time>
                      </div>
                      {typeof ev.metadata_json?.notes === 'string' ? (
                        <p className="text-xs text-[#5A6B64] mt-0.5 bg-[#FCFAF2] p-1.5 rounded border border-[#E5E0D0]">
                          {ev.metadata_json.notes}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5E0D0]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedGrievance(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable Evidence Lightbox Modal */}
      <ImageLightbox
        src={activeLightboxUrl}
        alt="Citizen grievance evidence"
        onClose={() => setActiveLightboxUrl(null)}
      />
    </AdminLayout>
  );
}

export default AdminGrievanceQueuePage;
