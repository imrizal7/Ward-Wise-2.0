import { HelloSarkarInitialData } from './types';

export const HELLO_SARKAR_CATEGORIES: string[] = [
  'Roads & Public Infrastructure',
  'Drinking Water & Sanitation',
  'Public Transportation',
  'Municipal Services & Waste Management',
  'Electricity & Street Lighting',
  'Public Health & Environmental Hazards',
];

export const HELLO_SARKAR_AUTHORITY_SUGGESTIONS: string[] = [
  'Department of Roads / Dhulikhel Municipality',
  'Dhulikhel Municipality Ward No. 4 Office',
  'Division Road Office, Bhaktapur/Kavre',
  'Nepal Water Supply Corporation (Kavre Branch)',
  'Nepal Electricity Authority (Dhulikhel Distribution Center)',
];

export const DEFAULT_HELLO_SARKAR_DATA: HelloSarkarInitialData = {
  postId: 'new',
  categories: HELLO_SARKAR_CATEGORIES,
  authoritySuggestions: HELLO_SARKAR_AUTHORITY_SUGGESTIONS,
  defaultValues: {
    title: '',
    category: HELLO_SARKAR_CATEGORIES[0] ?? 'Roads & Public Infrastructure',
    authority: 'Dhulikhel Municipality Ward No. 4 Office',
    province: 'Bagmati Province',
    districtMunicipality: 'Kavrepalanchok · Dhulikhel',
    ward: 'Ward 4',
    description: '',
    consentChecked: false,
  },
  checklist: [
    {
      id: 'check-jurisdiction',
      label: 'Ward & municipality jurisdiction selected',
      isComplete: true,
    },
    {
      id: 'check-evidence',
      label: 'Photo evidence attached (optional)',
      isComplete: false,
    },
    {
      id: 'check-consent',
      label: 'User confirmation checked',
      isComplete: false,
    },
    {
      id: 'check-portal',
      label: 'Complete submission on portal',
      isComplete: false,
      isExternalLink: true,
    },
  ],
};

/**
 * Backward compatibility alias for form initialization
 */
export const mockHelloSarkarData = DEFAULT_HELLO_SARKAR_DATA;
