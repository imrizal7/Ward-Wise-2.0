import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card } from '@/components/common';
import { processNoticeOcr, uploadNoticeDocument } from '../adminApi';
import { AdminLayout } from '../components/AdminLayout';
import type { NoticeProcessOcrResponse, NoticeUploadResponse } from '../types';

const ALLOWED_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function isAllowedFile(file: File): boolean {
  if (ALLOWED_TYPES.has(file.type)) return true;
  const lower = file.name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function AdminNoticeUploadPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadResult, setUploadResult] = useState<NoticeUploadResponse | null>(null);
  const [ocrResult, setOcrResult] = useState<NoticeProcessOcrResponse | null>(null);

  const handleFileChange = (file: File | null) => {
    setUploadResult(null);
    setOcrResult(null);
    if (!file) {
      setSelectedFile(null);
      setValidationError(null);
      return;
    }
    if (!isAllowedFile(file)) {
      setSelectedFile(null);
      setValidationError('Unsupported file type. Please upload a PDF, PNG, or JPG file.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setValidationError('File exceeds the 10 MB maximum size limit.');
      return;
    }
    setSelectedFile(file);
    setValidationError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      setValidationError('Please select a notice document to upload.');
      return;
    }

    setSubmitting(true);
    setValidationError(null);
    try {
      const uploaded = await uploadNoticeDocument(selectedFile);
      setUploadResult(uploaded);
      const ocr = await processNoticeOcr(uploaded.document_id);
      setOcrResult(ocr);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout>
      <Card className="p-6 border border-[#E5E0D0] bg-white space-y-5 max-w-2xl">
        <div>
          <h1 className="text-xl font-bold text-[#1E3D33]">Upload Official Notice Document</h1>
          <p className="mt-1 text-sm text-[#5A6B64]">
            Upload a PDF, PNG, or JPG scan (max 10 MB). OCR extraction will be queued
            automatically.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="notice-file-input"
              className="block text-sm font-medium text-[#1E3D33] mb-1.5"
            >
              Notice Document
            </label>
            <input
              id="notice-file-input"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-[#1E3D33] file:mr-4 file:rounded-lg file:border-0 file:bg-[#1E3D33] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-[#1E3D33]/90"
            />
          </div>

          {validationError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {validationError}
            </div>
          )}

          <Button type="submit" variant="primary" disabled={submitting || !selectedFile}>
            {submitting ? 'Uploading & Queuing OCR...' : 'Upload & Process OCR'}
          </Button>
        </form>

        {uploadResult && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1">
            <p className="font-semibold">Document uploaded: {uploadResult.filename}</p>
            <p className="text-xs">Document ID: {uploadResult.document_id}</p>
            {ocrResult && (
              <p className="text-xs">
                OCR Status: <span className="font-semibold">{ocrResult.status}</span> (Job{' '}
                {ocrResult.job_id})
              </p>
            )}
            <div className="pt-2 flex flex-wrap gap-4">
              {ocrResult?.draft_id && (
                <Link
                  to={`/admin/notices/${ocrResult.draft_id}`}
                  className="text-xs font-semibold text-[#1E3D33] underline"
                >
                  Review & Edit Draft &rarr;
                </Link>
              )}
              <Link
                to="/admin/notices"
                className="text-xs font-semibold text-[#1E3D33] underline"
              >
                Go to Notice Queue
              </Link>
            </div>
          </div>
        )}
      </Card>
    </AdminLayout>
  );
}
