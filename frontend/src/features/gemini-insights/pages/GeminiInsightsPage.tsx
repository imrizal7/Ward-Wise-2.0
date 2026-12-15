import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Card } from '@/components/common';
import { apiClient, getStoredAccessToken } from '@/services/apiClient';
import { GeminiContextHeader } from '../components/GeminiContextHeader';
import { GeminiSourcePostPreview } from '../components/GeminiSourcePostPreview';
import { GeminiSummaryCard } from '../components/GeminiSummaryCard';
import { GeminiVerificationCard } from '../components/GeminiVerificationCard';
import { GeminiQACard } from '../components/GeminiQACard';
import { SourcePost, GeminiInsightsData } from '../types';

export interface GeminiInsightsPageProps {
  /**
   * Configurable post ID prop to support rendering without requiring an initialized router
   */
  postId?: string;
  initialPost?: SourcePost;
  initialInsights?: GeminiInsightsData;
  onNavigateBack?: () => void;
  onComment?: () => void;
  onShare?: () => void;
}

interface BackendPostDetail {
  id: string;
  author?: { name?: string; avatarUrl?: string | null } | null;
  community?: { name?: string } | null;
  body?: string;
  content?: string;
  locationLabel?: string | null;
  createdAtLabel?: string;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  media?: { url: string; alt?: string } | null;
}

interface BackendInsightResponse {
  post_id: string;
  summary: string;
  key_points: string[];
  claims_to_verify: string[];
  ai_disclaimer: string;
}

export const GeminiInsightsPage: React.FC<GeminiInsightsPageProps> = ({
  postId,
  initialPost,
  initialInsights,
  onNavigateBack,
  onComment,
  onShare,
}) => {
  const isLive = Boolean(postId) && !initialPost && Boolean(getStoredAccessToken());
  const [post, setPost] = useState<SourcePost | null>(initialPost ?? null);
  const [insights, setInsights] = useState<GeminiInsightsData | null>(initialInsights ?? null);
  const [loading, setLoading] = useState(isLive);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isLive || !postId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    void Promise.all([
      apiClient.get<BackendPostDetail>(`/posts/${encodeURIComponent(postId)}`),
      apiClient.post<BackendInsightResponse>(`/ai/posts/${encodeURIComponent(postId)}/insights`),
    ])
      .then(([postData, insightData]) => {
        if (cancelled) return;
        setPost({
          id: postData.id,
          author: {
            name: postData.author?.name ?? 'WardWise User',
            avatarUrl: postData.author?.avatarUrl ?? '',
            ward: '',
            municipality: '',
          },
          communityName: postData.community?.name ?? 'WardWise',
          timestamp: postData.createdAtLabel ?? 'Recent',
          locationTag: postData.locationLabel ?? 'Nepal',
          privacy: 'Public',
          content: postData.content ?? postData.body ?? '',
          mediaUrl: postData.media?.url,
          mediaAlt: postData.media?.alt,
          reactionCount: postData.likeCount ?? 0,
          commentCount: postData.commentCount ?? 0,
          shareCount: postData.shareCount ?? 0,
        });
        setInsights({
          postId: insightData.post_id,
          analysisStatus: 'AI Analysis Complete',
          summary: insightData.summary || 'No summary returned.',
          keyPoints: (insightData.key_points ?? []).map((kp, idx) => ({
            label: `Point ${idx + 1}`,
            value: kp,
          })),
          backgroundContext: postData.locationLabel
            ? `Location context: ${postData.locationLabel}`
            : 'Public civic post context',
          claimsWorthVerifying: (insightData.claims_to_verify ?? []).join(' ') || 'None flagged.',
          disclaimer: insightData.ai_disclaimer,
          suggestedQuestions: [
            'What are the key facts in this post?',
            'Which local authority handles this?',
          ],
          mockAnswers: {},
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to analyze this post.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isLive, postId, reloadKey]);

  const handleLike = () => {
    setPost((prev) =>
      prev
        ? {
            ...prev,
            reactionCount: prev.reactionCount + 1,
          }
        : prev,
    );
  };

  const handleDefaultBack = () => {
    if (onNavigateBack) {
      onNavigateBack();
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    }
  };

  if (!postId && !initialPost) {
    return (
      <div className="w-full max-w-3xl mx-auto px-md sm:px-lg py-lg">
        <Card className="p-lg space-y-3 text-center">
          <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Gemini Insights
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Select a post from the feed and click <strong>Gemini</strong> to generate contextual analysis for that specific post.
          </p>
          <div className="pt-2">
            <Link
              to={ROUTES.home}
              className="inline-block rounded bg-light-primary px-4 py-2 text-sm font-semibold text-light-on-primary"
            >
              Browse Feed
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full max-w-3xl mx-auto px-md sm:px-lg py-lg">
        <Card className="p-lg text-center text-sm text-light-on-surface-variant">
          Analyzing post #{postId} with Gemini Insights...
        </Card>
      </div>
    );
  }

  if (error || !post || !insights) {
    return (
      <div className="w-full max-w-3xl mx-auto px-md sm:px-lg py-lg">
        <Card className="p-lg space-y-3 text-center">
          <h1 className="font-title text-title-md text-light-on-surface">
            Gemini Insights Unavailable
          </h1>
          <p className="text-sm text-red-700">{error ?? 'Unable to retrieve Gemini AI insights for this post at this time.'}</p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded bg-light-primary px-4 py-2 text-sm font-semibold text-light-on-primary hover:opacity-90"
            >
              Retry Analysis
            </button>
            <button
              type="button"
              onClick={handleDefaultBack}
              className="rounded border border-light-outline px-4 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              Go Back
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1680px] mx-auto px-md sm:px-lg py-md flex flex-col gap-md">
      {/* Contextual Header Bar */}
      <GeminiContextHeader
        title="Gemini Insights"
        subtitle={`Contextual analysis for post #${postId}`}
        statusBadgeText={insights.analysisStatus}
        onBack={handleDefaultBack}
      />

      {/* Responsive 12-Column Grid (7 cols post, 5 cols insights) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-md items-start">
        {/* Left Column: Source Community Post (7 cols) */}
        <main className="xl:col-span-7 flex flex-col gap-md">
          <GeminiSourcePostPreview
            post={post}
            onLike={handleLike}
            onComment={onComment}
            onShare={onShare}
          />
        </main>

        {/* Right Column: Contextual Gemini Insights Panel (5 cols) */}
        <aside
          aria-label="Gemini Insights Panel"
          className="xl:col-span-5 flex flex-col gap-md"
        >
          {/* Summary & Key Points Card */}
          <GeminiSummaryCard
            summary={insights.summary}
            keyPoints={insights.keyPoints}
          />

          {/* Background Context & Verification Card */}
          <GeminiVerificationCard
            backgroundContext={insights.backgroundContext}
            claimsWorthVerifying={insights.claimsWorthVerifying}
            disclaimer={insights.disclaimer}
          />

          {/* Follow-up Questions & Interactive Q&A Card */}
          <GeminiQACard
            suggestedQuestions={insights.suggestedQuestions}
            mockAnswers={insights.mockAnswers}
          />
        </aside>
      </div>
    </div>
  );
};

export default GeminiInsightsPage;
