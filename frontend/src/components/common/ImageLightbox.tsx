import React, { useEffect } from 'react';

export interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, alt = 'Enlarged image', onClose }) => {
  useEffect(() => {
    if (!src) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[90vh] flex flex-col items-center justify-center bg-transparent"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-2 right-2 flex items-center gap-2 z-10">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            download
            className="p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors shadow"
            title="Download or open original in new tab"
            aria-label="Open original"
          >
            <span className="material-symbols-outlined text-[20px]">open_in_new</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors shadow"
            title="Close viewer"
            aria-label="Close viewer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <img
          src={src}
          alt={alt}
          className="max-w-full max-h-[85vh] rounded-lg object-contain shadow-2xl border border-white/10"
        />
      </div>
    </div>
  );
};
