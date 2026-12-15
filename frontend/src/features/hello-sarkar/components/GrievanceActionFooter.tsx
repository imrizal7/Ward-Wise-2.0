import React from 'react';

export interface GrievanceActionFooterProps {
  onSubmit: () => void;
  isSubmitting?: boolean;
  onReset?: () => void;
}

export const GrievanceActionFooter: React.FC<GrievanceActionFooterProps> = ({
  onSubmit,
  isSubmitting = false,
  onReset,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-end gap-sm pt-md border-t border-light-outline">
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center py-sm px-lg rounded bg-light-surface-hover text-light-on-surface border border-light-outline font-body font-semibold hover:bg-light-outline transition-colors duration-state-change disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary text-sm"
        >
          Reset
        </button>
      )}

      <button
        type="button"
        onClick={onSubmit}
        disabled={isSubmitting}
        className="inline-flex items-center justify-center gap-xs py-sm px-xl rounded bg-light-primary text-light-on-primary font-body font-semibold hover:opacity-95 transition-opacity duration-state-change disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary text-sm shadow-sm"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {isSubmitting ? 'hourglass_top' : 'send'}
        </span>
        <span>{isSubmitting ? 'Submitting Grievance...' : 'Submit Grievance to WardWise'}</span>
      </button>
    </div>
  );
};
