import React from 'react';

export const HandoffChecklist: React.FC = () => {
  const steps = [
    {
      title: '1. Citizen Submission',
      desc: 'Fill out the grievance details with specific ward and optional photo proof.',
      icon: 'edit_document',
    },
    {
      title: '2. Ward Office Verification',
      desc: 'Your designated Ward Official reviews details and begins field verification.',
      icon: 'fact_check',
    },
    {
      title: '3. Action & In-Progress Work',
      desc: 'Municipal maintenance teams are mobilized to rectify the reported issue.',
      icon: 'engineering',
    },
    {
      title: '4. Resolution & Official Response',
      desc: 'Ward administration updates the resolution note and notifies you in real time.',
      icon: 'task_alt',
    },
  ];

  return (
    <section className="bg-light-surface-container border border-light-outline rounded shadow-sm p-lg flex flex-col gap-sm">
      <div className="flex items-center gap-sm">
        <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            account_balance
          </span>
        </span>
        <h2 className="font-title text-title-md text-light-on-surface">Redressal Process</h2>
      </div>

      <div className="flex flex-col gap-3 pt-2">
        {steps.map((s, idx) => (
          <div key={idx} className="flex items-start gap-2.5 text-xs text-light-on-surface">
            <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5">
              {s.icon}
            </span>
            <div>
              <p className="font-semibold text-light-on-surface">{s.title}</p>
              <p className="text-light-on-surface-variant text-[11px] leading-relaxed">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-2 pt-3 border-t border-light-outline text-[11px] text-light-on-surface-variant">
        <p className="font-semibold text-light-on-surface mb-0.5">Urgent Emergencies:</p>
        <p>Call 100 (Police), 101 (Fire), or 102 (Ambulance) for immediate life safety emergencies.</p>
      </div>
    </section>
  );
};
