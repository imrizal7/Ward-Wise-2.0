import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Card, Input, UserAvatar } from '@/components/common';
import { cn } from '@/lib/cn';
import { getStoredAccessToken } from '@/services/apiClient';
import type { UserSummary } from '@/types/common';
import { uploadMediaFile } from '../services/homeFeedApiAdapter';
import type { CreatePostInput } from '../types';

export interface PostComposerProps {
  currentUser: UserSummary;
  onCreatePost: (input: CreatePostInput) => void;
  onSubmitHelloSarkar?: (draftContent: string) => void;
}

export function PostComposer({
  currentUser,
  onCreatePost,
  onSubmitHelloSarkar,
}: PostComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [content, setContent] = useState('');
  const [isLiveDiscussion, setIsLiveDiscussion] = useState(false);
  const [showMediaField, setShowMediaField] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [showActivityField, setShowActivityField] = useState(false);
  const [activityTag, setActivityTag] = useState('');
  const [showLocationField, setShowLocationField] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const firstName = currentUser.name.trim().split(/\s+/)[0] || currentUser.name;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!content.trim()) return;
    onCreatePost({
      content,
      isLiveDiscussion,
      mediaUrl: mediaUrl.trim() || undefined,
      activityTag: activityTag.trim() || undefined,
      locationLabel: locationLabel.trim() || undefined,
    });
    setContent('');
    setIsLiveDiscussion(false);
    setMediaUrl('');
    setShowMediaField(false);
    setActivityTag('');
    setShowActivityField(false);
    setLocationLabel('');
    setShowLocationField(false);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    if (!file.type.startsWith('image/')) {
      setMediaError('Please select a valid image file (PNG, JPG, WebP, GIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMediaError('Image must be 10 MB or smaller.');
      return;
    }

    if (getStoredAccessToken()) {
      setUploadingMedia(true);
      try {
        const uploaded = await uploadMediaFile(file);
        setMediaUrl(uploaded.url);
        setShowMediaField(true);
      } catch (err) {
        setMediaError(err instanceof Error ? err.message : 'Failed to upload image.');
      } finally {
        setUploadingMedia(false);
      }
    } else {
      setMediaUrl(URL.createObjectURL(file));
      setShowMediaField(true);
    }
  };

  return (
    <Card
      as="section"
      aria-label="Create post"
      padding="none"
      className="px-lg py-md flex flex-col gap-sm"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-sm">
        <div className="flex items-center gap-sm">
          <UserAvatar name={currentUser.name} src={currentUser.avatarUrl} size="md" />
          <Input
            id="post-composer-textarea"
            type="text"
            label="Create post content"
            hideLabel
            shape="pill"
            inputSize="md"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={`Share a local update or civic report, ${firstName}...`}
            containerClassName="flex-1"
          />
        </div>

        {mediaError ? (
          <p role="alert" className="text-xs text-red-600 px-1">
            {mediaError}
          </p>
        ) : null}

        {mediaUrl ? (
          <div className="relative rounded border border-light-outline dark:border-dark-outline overflow-hidden max-w-sm">
            <img src={mediaUrl} alt="Attachment preview" className="max-h-48 w-full object-cover" />
            <button
              type="button"
              onClick={() => {
                setMediaUrl('');
                setShowMediaField(false);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="absolute top-2 right-2 rounded-full bg-black/70 text-white px-2 py-0.5 text-xs hover:bg-black"
            >
              Remove
            </button>
          </div>
        ) : null}

        {/* Optional expandable fields (collapsed by default for Stitch density) */}
        {showMediaField ? (
          <Input
            type="url"
            label="Photo or video URL"
            hideLabel
            shape="rounded"
            inputSize="sm"
            leftIcon="photo_library"
            value={mediaUrl}
            onChange={(event) => setMediaUrl(event.target.value)}
            placeholder="Paste optional image URL..."
          />
        ) : null}

        {showActivityField ? (
          <Input
            type="text"
            label="Activity or topic tag"
            hideLabel
            shape="rounded"
            inputSize="sm"
            leftIcon="mood"
            value={activityTag}
            onChange={(event) => setActivityTag(event.target.value)}
            placeholder="Optional activity or topic (e.g., Road Update, Civic Poll)..."
          />
        ) : null}

        {showLocationField ? (
          <Input
            type="text"
            label="Optional location tag"
            hideLabel
            shape="rounded"
            inputSize="sm"
            leftIcon="location_on"
            value={locationLabel}
            onChange={(event) => setLocationLabel(event.target.value)}
            placeholder="Optional geographic scope (e.g., Pokhara, Ward 4, Bagmati)..."
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
          <div className="flex flex-wrap items-center gap-xs">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload photo"
            />
            <button
              type="button"
              title="Photo/video"
              aria-pressed={showMediaField}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'inline-flex items-center gap-xs px-sm py-xs rounded transition-colors duration-state-change',
                showMediaField
                  ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                  : 'bg-light-surface-hover text-light-on-surface-variant hover:bg-light-outline dark:bg-dark-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-outline',
              )}
            >
              <span
                className="material-symbols-outlined text-[18px] text-online"
                aria-hidden="true"
              >
                photo_library
              </span>
              <span className="font-label text-label-md">
                {uploadingMedia ? 'Uploading...' : 'Add Photo'}
              </span>
            </button>

            <button
              type="button"
              title="Add optional location scope"
              aria-pressed={showLocationField}
              onClick={() => setShowLocationField((prev) => !prev)}
              className={cn(
                'hidden sm:inline-flex items-center gap-xs px-sm py-xs rounded transition-colors duration-state-change',
                showLocationField || locationLabel
                  ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                  : 'text-light-on-surface-variant hover:bg-light-surface-hover dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-hover',
              )}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                location_on
              </span>
              <span className="font-body text-body-sm">
                {locationLabel.trim() || 'Add location'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-sm">
            {onSubmitHelloSarkar ? (
              <Button
                type="button"
                variant="subtle"
                size="md"
                title="Prepare a public grievance draft for Nepal's Hello Sarkar portal"
                onClick={() => onSubmitHelloSarkar(content)}
                className="border border-light-outline dark:border-dark-outline px-md py-sm"
                leftIcon={
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    account_balance
                  </span>
                }
              >
                Submit to Hello Sarkar
              </Button>
            ) : null}

            <Button type="submit" variant="primary" size="md" disabled={!content.trim()}>
              Post
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
