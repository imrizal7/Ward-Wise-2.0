import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { HelloSarkarHeader } from '../components/HelloSarkarHeader';
import { DraftStatusNotice } from '../components/DraftStatusNotice';
import { GrievanceForm } from '../components/GrievanceForm';
import { HandoffChecklist } from '../components/HandoffChecklist';
import { SourcePostExcerptCard } from '../components/SourcePostExcerptCard';
import { mockHelloSarkarData } from '../mockData';
import { ImageLightbox } from '@/components/common/ImageLightbox';
import {
  HelloSarkarInitialData,
  GrievanceFormData,
  GrievanceItem,
  GrievanceEvent,
} from '../types';

export interface HelloSarkarPageProps {
  postId?: string;
  initialData?: HelloSarkarInitialData;
  onNavigateBack?: () => void;
}

export const HelloSarkarPage: React.FC<HelloSarkarPageProps> = ({
  postId,
  initialData,
  onNavigateBack,
}) => {
  const location = useLocation();
  const navState = (location.state as { draftContent?: string; draftTitle?: string } | null) ?? null;
  const isLive = Boolean(getStoredAccessToken());

  const resolvedData: HelloSarkarInitialData = initialData ?? {
    postId: postId ?? 'new',
    sourcePost: mockHelloSarkarData.sourcePost,
    evidence: mockHelloSarkarData.evidence,
    categories: mockHelloSarkarData.categories,
    authoritySuggestions: mockHelloSarkarData.authoritySuggestions,
    defaultValues: postId
      ? mockHelloSarkarData.defaultValues
      : {
          title: navState?.draftTitle ?? '',
          category: mockHelloSarkarData.categories[0] ?? 'Roads & Public Infrastructure',
          authority: 'Dhulikhel Municipality Ward No. 4 Office',
          province: 'Bagmati Province',
          districtMunicipality: 'Kavrepalanchok · Dhulikhel',
          ward: 'Ward 4',
          description: navState?.draftContent ?? '',
          consentChecked: false,
        },
    checklist: mockHelloSarkarData.checklist,
  };

  const [activeTab, setActiveTab] = useState<'submit' | 'my-grievances'>('submit');
  const [data] = useState<HelloSarkarInitialData>(resolvedData);
  const [myGrievances, setMyGrievances] = useState<GrievanceItem[]>([]);
  const [isLoadingGrievances, setIsLoadingGrievances] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitSuccess, setSubmitSuccess] = useState<GrievanceItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Detail Modal state
  const [selectedGrievance, setSelectedGrievance] = useState<GrievanceItem | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<GrievanceEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(false);
  const [activeLightboxUrl, setActiveLightboxUrl] = useState<string | null>(null);

  const fetchMyGrievances = useCallback(async () => {
    if (!isLive) return;
    setIsLoadingGrievances(true);
    try {
      const rows = await apiClient.get<GrievanceItem[]>('/hello-sarkar');
      setMyGrievances(rows);
    } catch {
      // Graceful fallback
    } finally {
      setIsLoadingGrievances(false);
    }
  }, [isLive]);

  useEffect(() => {
    void fetchMyGrievances();
  }, [fetchMyGrievances]);

  const handleOpenDetailModal = async (grievance: GrievanceItem) => {
    setSelectedGrievance(grievance);
    setSelectedEvents([]);
    setIsLoadingEvents(true);
    try {
      const events = await apiClient.get<GrievanceEvent[]>(`/hello-sarkar/${grievance.id}/events`);
      setSelectedEvents(events);
    } catch {
      setSelectedEvents([]);
    } finally {
      setIsLoadingEvents(false);
    }
  };

  const handleSubmitGrievance = async (formData: GrievanceFormData, file: File | null) => {
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      let attachmentUrl: string | null = null;

      // 1. Upload attachment if user selected a file
      if (file) {
        const uploadBody = new FormData();
        uploadBody.append('file', file);
        const uploadRes = await apiClient.post<{ url: string }>('/storage/upload', uploadBody);
        attachmentUrl = uploadRes.url;
      } else if (postId && data.evidence?.imageUrl) {
        attachmentUrl = data.evidence.imageUrl;
      }

      // 2. Parse ward number
      const wardMatch = formData.ward.match(/\d+/);
      const wardNumber = wardMatch ? Number(wardMatch[0]) : undefined;

      // 3. Post to backend
      const saved = await apiClient.post<GrievanceItem>('/hello-sarkar', {
        title: formData.title.trim(),
        description: formData.description.trim(),
        category: formData.category,
        authority: formData.authority.trim(),
        ward_number: wardNumber,
        attachments: attachmentUrl ? [attachmentUrl] : [],
      });

      setSubmitSuccess(saved);
      setMyGrievances((prev) => [saved, ...prev]);
      setActiveTab('my-grievances');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit grievance. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDefaultBack = () => {
    if (onNavigateBack) {
      onNavigateBack();
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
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
    <div className="w-full max-w-[1680px] mx-auto px-md sm:px-lg py-md flex flex-col gap-md">
      {/* Top Header Card */}
      <HelloSarkarHeader
        title={postId ? 'Prepare Grievance for Hello Sarkar' : 'Hello Sarkar — Internal Civic Grievance System'}
        subtitle={
          postId
            ? `Direct grievance escalated from community post #${postId}`
            : 'Direct civic issue reporting and official tracking with your Ward Office'
        }
        stepText="Ward Redressal"
        onBack={handleDefaultBack}
      />

      {/* Success Banner if grievance submitted */}
      {submitSuccess && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-md flex items-start justify-between gap-md shadow-sm">
          <div className="flex items-start gap-sm">
            <span className="material-symbols-outlined text-[24px] text-emerald-600 shrink-0 mt-0.5">
              check_circle
            </span>
            <div>
              <p className="font-title text-sm font-bold text-emerald-900">
                Grievance Submitted Successfully!
              </p>
              <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                Your grievance has been officially registered with reference{' '}
                <span className="font-mono font-bold bg-emerald-200/60 px-1.5 py-0.5 rounded text-emerald-950">
                  {submitSuccess.reference_number || submitSuccess.id.slice(0, 8)}
                </span>{' '}
                and routed to your designated Ward Office.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubmitSuccess(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Submission Error Banner */}
      {submitError && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-md flex items-start justify-between gap-md shadow-sm">
          <div className="flex items-start gap-sm">
            <span className="material-symbols-outlined text-[24px] text-rose-600 shrink-0 mt-0.5">
              error
            </span>
            <div>
              <p className="font-title text-sm font-bold text-rose-900">Submission Error</p>
              <p className="text-xs text-rose-800 mt-0.5">{submitError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-700 hover:text-rose-900 text-xs font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-light-outline pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('submit')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors ${
            activeTab === 'submit'
              ? 'bg-light-surface-container border-b-2 border-light-primary text-light-primary'
              : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-hover'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">edit_document</span>
          <span>Submit Grievance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('my-grievances')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors ${
            activeTab === 'my-grievances'
              ? 'bg-light-surface-container border-b-2 border-light-primary text-light-primary'
              : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-hover'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">inbox</span>
          <span>My Grievances</span>
          {myGrievances.length > 0 && (
            <span className="ml-1 rounded-full bg-light-primary-container px-2 py-0.5 text-xs font-bold text-light-on-primary-container">
              {myGrievances.length}
            </span>
          )}
        </button>
      </div>

      {/* Main Grievance Preparation & Right Reference Layout */}
      <div className="flex flex-col xl:flex-row items-start gap-md">
        {/* Central Content Column */}
        <main className="flex-1 min-w-0 w-full flex flex-col gap-md">
          {activeTab === 'submit' ? (
            <>
              {/* Direct Ward Redressal Notice */}
              <DraftStatusNotice />

              {/* Structured Grievance Form */}
              <GrievanceForm
                categories={data.categories}
                authoritySuggestions={data.authoritySuggestions}
                initialValues={data.defaultValues}
                evidence={postId ? data.evidence : undefined}
                isSubmitting={isSubmitting}
                onSubmit={handleSubmitGrievance}
              />
            </>
          ) : (
            /* My Grievances Tab */
            <div className="flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-title text-title-md text-light-on-surface">
                    My Grievance Submissions
                  </h2>
                  <p className="font-body text-body-xs text-light-on-surface-variant">
                    Track the real-time status and official responses for your submitted civic grievances.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchMyGrievances()}
                  disabled={isLoadingGrievances}
                  className="inline-flex items-center gap-1 text-xs text-light-primary font-semibold hover:underline"
                >
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  Refresh
                </button>
              </div>

              {isLoadingGrievances ? (
                <div className="p-xl text-center rounded bg-light-surface-container border border-light-outline text-sm text-light-on-surface-variant">
                  Loading your grievances...
                </div>
              ) : myGrievances.length === 0 ? (
                <div className="p-xl text-center rounded-lg bg-light-surface-container border border-dashed border-light-outline flex flex-col items-center gap-sm">
                  <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant/50">
                    assignment_late
                  </span>
                  <h3 className="font-title text-title-sm text-light-on-surface">
                    No Grievances Submitted Yet
                  </h3>
                  <p className="text-body-sm text-light-on-surface-variant max-w-md">
                    You have not submitted any civic reports. When you report an infrastructure, water, or municipal issue, its progress and official responses will be tracked here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submit')}
                    className="mt-2 py-sm px-lg rounded bg-light-primary text-light-on-primary font-semibold text-xs hover:opacity-95"
                  >
                    Submit a Grievance
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-sm">
                  {myGrievances.map((g) => (
                    <article
                      key={g.id}
                      className="bg-light-surface-container border border-light-outline rounded-lg p-md shadow-sm hover:border-light-primary/50 transition-colors flex flex-col gap-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline/60 pb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold bg-light-surface-hover px-2 py-0.5 rounded border border-light-outline text-light-on-surface">
                            {g.reference_number || `HS-${g.id.slice(0, 8).toUpperCase()}`}
                          </span>
                          <span className="text-xs text-light-on-surface-variant">
                            {g.ward_number ? `Ward ${g.ward_number}` : 'Municipal'}
                          </span>
                          <span className="text-xs text-light-on-surface-variant">·</span>
                          <span className="text-xs text-light-on-surface-variant">{g.category}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {getStatusBadge(g.status)}
                          <span className="text-xs text-light-on-surface-variant">
                            {new Date(g.created_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-start justify-between gap-md">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-title text-sm font-bold text-light-on-surface">
                            {g.title}
                          </h3>
                          <p className="font-body text-xs text-light-on-surface-variant line-clamp-2 mt-1">
                            {g.description}
                          </p>

                          {/* Official Response Callout */}
                          {g.status_notes ? (
                            <div className="mt-2.5 p-2 rounded bg-light-primary-container/25 border border-light-primary/20 text-xs">
                              <span className="font-semibold text-light-primary block">
                                Official Response from Ward Office:
                              </span>
                              <p className="text-light-on-surface mt-0.5">{g.status_notes}</p>
                            </div>
                          ) : null}
                        </div>

                        {g.attachments && g.attachments.length > 0 && (
                          <div className="shrink-0">
                            <img
                              src={g.attachments[0]}
                              alt="Attached evidence"
                              className="w-20 h-16 object-cover rounded border border-light-outline"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-light-outline/40">
                        <span className="text-[11px] text-light-on-surface-variant">
                          Authority: <strong className="text-light-on-surface">{g.authority}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleOpenDetailModal(g)}
                          className="text-xs font-semibold text-light-primary hover:underline flex items-center gap-1"
                        >
                          <span>View Details &amp; History</span>
                          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right Reference Column */}
        <aside
          aria-label="Workflow Guide"
          className="w-full xl:w-[320px] shrink-0 flex flex-col gap-md xl:sticky xl:top-[68px]"
        >
          {/* Redressal Workflow Guide */}
          <HandoffChecklist />

          {/* Source Post Summary Excerpt (only when linked from a post) */}
          {postId ? <SourcePostExcerptCard post={data.sourcePost} /> : null}
        </aside>
      </div>

      {/* Grievance Details & Timeline Modal */}
      {selectedGrievance && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-md bg-light-on-surface/40 backdrop-blur-sm"
        >
          <div className="bg-light-surface-container border border-light-outline rounded-lg shadow-xl max-w-[640px] w-full max-h-[90vh] overflow-y-auto p-lg flex flex-col gap-md">
            <div className="flex items-start justify-between gap-sm border-b border-light-outline pb-sm">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold bg-light-surface-hover px-2 py-0.5 rounded border border-light-outline text-light-on-surface">
                    {selectedGrievance.reference_number || `HS-${selectedGrievance.id.slice(0, 8).toUpperCase()}`}
                  </span>
                  {getStatusBadge(selectedGrievance.status)}
                </div>
                <h2 className="font-title text-title-md text-light-on-surface font-bold">
                  {selectedGrievance.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGrievance(null)}
                className="w-8 h-8 rounded-full hover:bg-light-surface-hover flex items-center justify-center text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Metadata Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-sm rounded bg-light-surface-hover border border-light-outline text-xs">
              <div>
                <span className="text-light-on-surface-variant block">Category:</span>
                <span className="font-semibold text-light-on-surface">{selectedGrievance.category}</span>
              </div>
              <div>
                <span className="text-light-on-surface-variant block">Ward:</span>
                <span className="font-semibold text-light-on-surface">
                  {selectedGrievance.ward_number ? `Ward ${selectedGrievance.ward_number}` : 'Municipal'}
                </span>
              </div>
              <div>
                <span className="text-light-on-surface-variant block">Target Office:</span>
                <span className="font-semibold text-light-on-surface truncate block" title={selectedGrievance.authority}>
                  {selectedGrievance.authority}
                </span>
              </div>
            </div>

            {/* Full Description */}
            <div>
              <h4 className="text-xs font-bold text-light-on-surface uppercase tracking-wider mb-1">
                Grievance Description
              </h4>
              <p className="text-sm text-light-on-surface bg-light-surface p-sm rounded border border-light-outline/50 leading-relaxed whitespace-pre-wrap">
                {selectedGrievance.description}
              </p>
            </div>

            {/* Attached Photo Evidence */}
            {selectedGrievance.attachments && selectedGrievance.attachments.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-light-on-surface uppercase tracking-wider mb-1">
                  Attached Evidence
                </h4>
                <div className="flex gap-2 flex-wrap">
                  {selectedGrievance.attachments.map((att, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveLightboxUrl(att)}
                      className="group relative block text-left focus:outline-none focus:ring-2 focus:ring-light-primary rounded"
                    >
                      <img
                        src={att}
                        alt="Evidence attachment"
                        className="w-32 h-24 object-cover rounded border border-light-outline group-hover:opacity-90"
                      />
                      <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] px-1 rounded flex items-center gap-0.5">
                        <span className="material-symbols-outlined text-[12px]">zoom_in</span>
                        Enlarge
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Official Ward Response Banner */}
            {selectedGrievance.status_notes && (
              <div className="p-md rounded bg-light-primary-container/30 border border-light-primary/30 flex flex-col gap-1">
                <div className="flex items-center gap-1.5 text-light-primary font-bold text-xs">
                  <span className="material-symbols-outlined text-[16px]">verified</span>
                  Official Ward Administration Response
                </div>
                <p className="text-xs text-light-on-surface leading-relaxed whitespace-pre-wrap">
                  {selectedGrievance.status_notes}
                </p>
              </div>
            )}

            {/* Action History / Timeline */}
            <div>
              <h4 className="text-xs font-bold text-light-on-surface uppercase tracking-wider mb-2">
                Status History &amp; Audit Trail
              </h4>
              {isLoadingEvents ? (
                <p className="text-xs text-light-on-surface-variant">Loading history events...</p>
              ) : selectedEvents.length === 0 ? (
                <div className="text-xs text-light-on-surface-variant py-2">
                  No additional event transitions recorded yet.
                </div>
              ) : (
                <ol className="relative border-l border-light-outline ml-2 space-y-3">
                  {selectedEvents.map((ev) => (
                    <li key={ev.id} className="ml-4">
                      <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full border border-white bg-light-primary" />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-light-on-surface capitalize">
                          {ev.action.replace('grievance.', '').replace('_', ' ')}
                        </p>
                        <time className="text-[10px] text-light-on-surface-variant">
                          {new Date(ev.created_at).toLocaleString()}
                        </time>
                      </div>
                      {typeof ev.metadata_json?.notes === 'string' ? (
                        <p className="text-xs text-light-on-surface-variant mt-0.5 bg-light-surface p-1.5 rounded border border-light-outline/40">
                          {ev.metadata_json.notes}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="flex justify-end pt-sm border-t border-light-outline">
              <button
                type="button"
                onClick={() => setSelectedGrievance(null)}
                className="py-sm px-lg rounded bg-light-surface-hover text-light-on-surface font-semibold text-xs border border-light-outline hover:bg-light-outline"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable Evidence Lightbox Modal */}
      <ImageLightbox
        src={activeLightboxUrl}
        alt="Grievance evidence"
        onClose={() => setActiveLightboxUrl(null)}
      />
    </div>
  );
};

export default HelloSarkarPage;
