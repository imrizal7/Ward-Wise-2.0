import React, { useState, useRef } from 'react';
import { apiClient } from '@/services/apiClient';
import { GrievanceFormData, GrievanceFormErrors, AttachedEvidence } from '../types';
import { EvidenceAttachmentCard } from './EvidenceAttachmentCard';
import { GrievanceActionFooter } from './GrievanceActionFooter';

export interface GrievanceFormProps {
  categories: string[];
  authoritySuggestions: string[];
  initialValues: GrievanceFormData;
  evidence?: AttachedEvidence;
  isSubmitting?: boolean;
  onSubmit: (data: GrievanceFormData, file: File | null) => Promise<void> | void;
}

export const GrievanceForm: React.FC<GrievanceFormProps> = ({
  categories,
  authoritySuggestions,
  initialValues,
  evidence,
  isSubmitting = false,
  onSubmit,
}) => {
  const [formData, setFormData] = useState<GrievanceFormData>(initialValues);
  const [errors, setErrors] = useState<GrievanceFormErrors>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [aiSuggestion, setAiSuggestion] = useState<{
    suggested_title: string;
    suggested_description: string;
    suggested_category: string;
    confidence: number;
    provider: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateForm = (): boolean => {
    const newErrors: GrievanceFormErrors = {};

    if (!formData.title?.trim()) {
      newErrors.title = 'Please provide a descriptive grievance title.';
    } else if (formData.title.trim().length < 3) {
      newErrors.title = 'Title must be at least 3 characters.';
    }

    if (!formData.category?.trim()) {
      newErrors.category = 'Please select a grievance category.';
    }
    if (!formData.authority?.trim()) {
      newErrors.authority = 'Relevant authority or office is required.';
    }
    if (!formData.province?.trim()) {
      newErrors.province = 'Province is required.';
    }
    if (!formData.districtMunicipality?.trim()) {
      newErrors.districtMunicipality = 'District and municipality are required.';
    }
    if (!formData.ward?.trim()) {
      newErrors.ward = 'Ward number is required (e.g. Ward 4).';
    } else {
      const match = formData.ward.match(/\d+/);
      if (!match) {
        newErrors.ward = 'Ward must include a valid number (e.g. 4 or Ward 4).';
      }
    }
    if (!formData.description?.trim()) {
      newErrors.description = 'Complaint description cannot be empty.';
    } else if (formData.description.trim().length < 15) {
      newErrors.description = 'Description should be at least 15 characters to explain the issue.';
    }
    if (!formData.consentChecked) {
      newErrors.consentChecked = 'You must confirm the accuracy of this report before submission.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof GrievanceFormData, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: undefined,
      }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (JPEG, PNG, WebP).');
      return;
    }
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setFilePreviewUrl(url);

    // Automatically trigger Gemini 3.8 Flash analysis
    void analyzeImageWithAi(file);
  };

  const analyzeImageWithAi = async (file: File) => {
    setIsAnalyzing(true);
    try {
      const uploadBody = new FormData();
      uploadBody.append('file', file);
      const result = await apiClient.post<{
        suggested_title: string;
        suggested_description: string;
        suggested_category: string;
        confidence: number;
        provider: string;
      }>('/hello-sarkar/analyze-image', uploadBody);

      setAiSuggestion(result);

      // Pre-fill form fields if not already typed by citizen
      setFormData((prev) => ({
        ...prev,
        title: prev.title.trim() ? prev.title : result.suggested_title,
        description: prev.description.trim() ? prev.description : result.suggested_description,
        category: categories.includes(result.suggested_category)
          ? result.suggested_category
          : prev.category,
      }));
    } catch {
      // Graceful fallback if analysis cannot be completed
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setAiSuggestion(null);
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (validateForm()) {
      void onSubmit(formData, selectedFile);
    }
  };

  return (
    <section className="bg-light-surface-container border border-light-outline rounded shadow-sm p-lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-md">
        {/* AI Analysis Status & Suggestion Banner */}
        {isAnalyzing && (
          <div className="rounded-lg border border-light-primary/30 bg-light-primary-container/20 p-md flex items-center gap-sm animate-pulse">
            <span className="material-symbols-outlined text-light-primary text-[20px] animate-spin">
              progress_activity
            </span>
            <span className="text-xs font-medium text-light-primary">
              Analyzing photographic evidence with Gemini 3.8 Flash intelligence...
            </span>
          </div>
        )}

        {aiSuggestion && !isAnalyzing && (
          <div className="rounded-lg border border-light-primary/30 bg-light-primary-container/20 p-md flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
            <div className="flex items-start gap-sm">
              <span className="material-symbols-outlined text-light-primary text-[20px] mt-0.5">
                auto_awesome
              </span>
              <div className="text-xs text-light-on-surface">
                <p className="font-bold text-light-primary">
                  AI Suggestion Ready (Gemini 3.8 Flash · {Math.round(aiSuggestion.confidence * 100)}% confidence)
                </p>
                <p className="text-light-on-surface-variant mt-0.5">
                  Suggested: <strong>{aiSuggestion.suggested_title}</strong> ({aiSuggestion.suggested_category})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormData((prev) => ({
                  ...prev,
                  title: aiSuggestion.suggested_title,
                  description: aiSuggestion.suggested_description,
                  category: categories.includes(aiSuggestion.suggested_category)
                    ? aiSuggestion.suggested_category
                    : prev.category,
                }));
              }}
              className="text-xs font-semibold text-light-primary hover:underline self-end sm:self-auto"
            >
              Apply Suggestions
            </button>
          </div>
        )}

        {/* Title Field */}
        <label className="flex flex-col gap-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Grievance Title <span className="text-alert">*</span>
          </span>
          <input
            type="text"
            value={formData.title}
            onChange={(e) => handleInputChange('title', e.target.value)}
            placeholder="e.g. Chronic water leakage flooding lane near Ward 4 health post"
            className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
          {errors.title && (
            <span className="font-label text-label-xs text-alert">{errors.title}</span>
          )}
        </label>

        {/* Row 1: Category & Authority */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Grievance Category <span className="text-alert">*</span>
            </span>
            <select
              value={formData.category}
              onChange={(e) => handleInputChange('category', e.target.value)}
              className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            >
              {categories.map((cat, idx) => (
                <option key={idx} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {errors.category && (
              <span className="font-label text-label-xs text-alert">{errors.category}</span>
            )}
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Target Authority / Office <span className="text-alert">*</span>
            </span>
            <input
              type="text"
              list="authority-suggestions"
              value={formData.authority}
              onChange={(e) => handleInputChange('authority', e.target.value)}
              placeholder="e.g. Dhulikhel Municipality Ward No. 4 Office"
              className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <datalist id="authority-suggestions">
              {authoritySuggestions.map((auth, idx) => (
                <option key={idx} value={auth} />
              ))}
            </datalist>
            {errors.authority && (
              <span className="font-label text-label-xs text-alert">{errors.authority}</span>
            )}
          </label>
        </div>

        {/* Row 2: Province, District/Municipality, Ward */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Province <span className="text-alert">*</span>
            </span>
            <input
              type="text"
              value={formData.province}
              onChange={(e) => handleInputChange('province', e.target.value)}
              placeholder="e.g. Bagmati Province"
              className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            {errors.province && (
              <span className="font-label text-label-xs text-alert">{errors.province}</span>
            )}
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-light-on-surface">
              District &amp; Municipality <span className="text-alert">*</span>
            </span>
            <input
              type="text"
              value={formData.districtMunicipality}
              onChange={(e) => handleInputChange('districtMunicipality', e.target.value)}
              placeholder="e.g. Kavrepalanchok · Dhulikhel"
              className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            {errors.districtMunicipality && (
              <span className="font-label text-label-xs text-alert">
                {errors.districtMunicipality}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Ward <span className="text-alert">*</span>
            </span>
            <input
              type="text"
              value={formData.ward}
              onChange={(e) => handleInputChange('ward', e.target.value)}
              placeholder="e.g. Ward 4"
              className="h-10 rounded bg-light-surface-hover border border-light-outline px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            {errors.ward && (
              <span className="font-label text-label-xs text-alert">{errors.ward}</span>
            )}
          </label>
        </div>

        {/* Row 3: Description */}
        <label className="flex flex-col gap-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-light-on-surface">
              Detailed Description <span className="text-alert">*</span>
            </span>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {formData.description.length} characters
            </span>
          </div>
          <textarea
            rows={4}
            value={formData.description}
            onChange={(e) => handleInputChange('description', e.target.value)}
            placeholder="Describe the issue in detail, including landmarks, severity, duration, and impact on local residents..."
            className="rounded bg-light-surface-hover border border-light-outline p-md font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
          {errors.description && (
            <span className="font-label text-label-xs text-alert">{errors.description}</span>
          )}
        </label>

        {/* Row 4: Evidence from Post or Direct Upload */}
        {evidence ? (
          <EvidenceAttachmentCard evidence={evidence} />
        ) : (
          <div className="rounded border border-light-outline bg-light-surface-hover p-md flex flex-col gap-sm">
            <span className="font-label text-label-md text-light-on-surface">
              Attach Photographic Evidence (Optional)
            </span>
            <div className="flex flex-wrap items-center gap-md">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload evidence photo"
                onChange={handleFileChange}
                className="text-xs text-light-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-light-outline file:text-xs file:font-semibold file:bg-light-surface file:text-light-on-surface hover:file:bg-light-surface-container cursor-pointer"
              />
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="text-xs text-red-600 hover:underline flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                  Remove
                </button>
              )}
            </div>

            {filePreviewUrl && (
              <div className="mt-2 flex items-center gap-3 p-2 rounded bg-light-surface border border-light-outline/50">
                <img
                  src={filePreviewUrl}
                  alt="Selected evidence preview"
                  className="w-20 h-16 object-cover rounded border border-light-outline"
                />
                <div className="text-xs text-light-on-surface">
                  <p className="font-semibold">{selectedFile?.name}</p>
                  <p className="text-light-on-surface-variant">
                    {((selectedFile?.size ?? 0) / 1024).toFixed(1)} KB · Ready for upload
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Row 5: Confirmation Checkbox */}
        <div className="flex flex-col gap-xs pt-xs">
          <label className="flex items-start gap-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={formData.consentChecked}
              onChange={(e) => handleInputChange('consentChecked', e.target.checked)}
              className="mt-0.5 rounded border-light-outline text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
              I confirm that this grievance is accurate and submitted for direct review by WardWise and the designated ward administration.
            </span>
          </label>
          {errors.consentChecked && (
            <span className="font-label text-label-xs text-alert pl-6">
              {errors.consentChecked}
            </span>
          )}
        </div>

        {/* Row 6: Submit Button */}
        <GrievanceActionFooter
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      </form>
    </section>
  );
};
