import React from 'react';

export const DraftStatusNotice: React.FC = () => {
  return (
    <section className="bg-light-primary-container/20 border border-light-primary/30 rounded shadow-sm px-lg py-md flex items-start gap-sm">
      <span
        className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5"
        aria-hidden="true"
      >
        verified
      </span>
      <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
        <strong>Direct Ward &amp; Municipal Redressal:</strong> Grievances submitted here are officially recorded in the WardWise system, assigned a unique tracking reference number, and reviewed directly by your local Ward Officials. You can track progress and official responses in the &quot;My Grievances&quot; tab.
      </p>
    </section>
  );
};
