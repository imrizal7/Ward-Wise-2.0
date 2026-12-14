import React from 'react';

interface NoticeAttachmentListProps {
  attachmentsCount?: number;
  referenceNumber: string;
  documentUrl?: string;
  documentFilename?: string;
}

export const NoticeAttachmentList: React.FC<NoticeAttachmentListProps> = ({
  attachmentsCount = 0,
  referenceNumber,
  documentUrl,
  documentFilename,
}) => {
  if (attachmentsCount === 0 && !documentUrl) {
    return (
      <section aria-labelledby="attachments-heading" className="bg-light-surface-container rounded-lg border border-light-outline p-5 shadow-sm space-y-2">
        <h3 id="attachments-heading" className="text-title-md font-body font-semibold text-light-on-surface">
          Official Attachments
        </h3>
        <p className="text-body-sm text-light-on-surface-variant">
          No external PDF annexes or Gazette circulars were appended to this digital bulletin.
        </p>
      </section>
    );
  }

  // Demonstration attachment references
  const demoFiles = Array.from({ length: attachmentsCount }, (_, index) => {
    const isGazette = index === 0;
    return {
      id: `att-${index + 1}`,
      name: isGazette
        ? `Official_Gazette_Executive_Order_${referenceNumber.replace(/[/\s]/g, '_')}.pdf`
        : `Technical_Annexure_Schedule_${index + 1}.pdf`,
      size: `${(1.2 + index * 0.7).toFixed(1)} MB`,
      fileType: 'PDF Document',
    };
  });

  return (
    <section aria-labelledby="attachments-heading" className="bg-light-surface-container rounded-lg border border-light-outline p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-light-outline/60">
        <div className="flex items-center gap-2">
          <svg
            className="w-4 h-4 text-light-primary"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
            />
          </svg>
          <h3 id="attachments-heading" className="text-title-md font-body font-semibold text-light-on-surface">
            Official Annexures & Attachments ({attachmentsCount})
          </h3>
        </div>
        <span className="text-label-xs font-mono text-light-on-surface-variant">
          Archive Verified
        </span>
      </div>

      <p className="text-label-xs text-light-on-surface-variant">
        {documentUrl
          ? 'The official government document uploaded and verified for this publication.'
          : 'The following documentation was released alongside this municipal notification.'}
      </p>

      {documentUrl ? (
        <ul className="space-y-2">
          <li className="flex items-center justify-between p-3 rounded bg-light-surface border border-light-outline text-body-sm hover:border-light-primary/40 transition-colors">
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="p-2 rounded bg-light-primary-container text-light-primary shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  {documentUrl.toLowerCase().includes('.pdf') ? 'picture_as_pdf' : 'image'}
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-medium text-light-on-surface truncate text-label-md">
                  {documentFilename || `Official_Notice_${referenceNumber}.pdf`}
                </p>
                <p className="text-label-xs text-light-on-surface-variant font-mono">
                  Verified Government Record · Available for review
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={documentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-xs font-semibold rounded bg-light-primary text-light-on-primary hover:opacity-90 flex items-center gap-1 transition-opacity"
              >
                <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                Open Document
              </a>
              <a
                href={documentUrl}
                download
                className="px-3 py-1.5 text-xs font-semibold rounded border border-light-outline text-light-on-surface hover:bg-light-surface-hover flex items-center gap-1 transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]">download</span>
                Download
              </a>
            </div>
          </li>
        </ul>
      ) : (
        <ul className="space-y-2">
        {demoFiles.map((file) => (
          <li
            key={file.id}
            className="flex items-center justify-between p-3 rounded bg-light-surface border border-light-outline text-body-sm hover:border-light-primary/40 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="p-2 rounded bg-light-primary-container text-light-primary shrink-0">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>

              <div className="min-w-0">
                <p className="font-medium text-light-on-surface truncate text-label-md">
                  {file.name}
                </p>
                <p className="text-label-xs text-light-on-surface-variant font-mono">
                  {file.fileType} • {file.size}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <span
                className="px-2.5 py-1 rounded text-label-xs font-semibold text-light-primary bg-light-primary-container/60 cursor-default"
                title="Demonstration record - live download simulated"
              >
                Demonstration PDF
              </span>
            </div>
          </li>
        ))}
      </ul>
      )}
    </section>
  );
};
