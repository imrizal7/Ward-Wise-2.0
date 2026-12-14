import { HelloSarkarInitialData } from './types';

/**
 * Demonstration mock data matching the Stitch design reference:
 * design-reference/stitch_facebook_desktop_evergreen_theme/hello_sarkar_grievance_nepal_social/code.html
 * 
 * DISCLAIMER: This is a demonstration draft preparation interface only.
 * It is NOT an official Government of Nepal portal submission.
 */

export const mockHelloSarkarData: HelloSarkarInitialData = {
  postId: 'post-dhulikhel-401',
  sourcePost: {
    id: 'post-dhulikhel-401',
    authorName: 'Ramesh Adhikari',
    authorAvatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    communityName: 'Dhulikhel Community',
    timestamp: '1h',
    locationTag: 'Dhulikhel Ward 4',
    content: 'Fresh asphalt patching and retaining wall repair started along the municipal road stretch near Dhulikhel Hospital turnoff this morning. Expect 15-minute single-lane delays until 4:00 PM.',
  },
  evidence: {
    fileName: 'dhulikhel_road_ward4.jpg',
    imageUrl: 'https://images.unsplash.com/photo-1541888946425-d0fbb18615f8?w=800&auto=format&fit=crop&q=80',
    altText: 'Road condition evidence in Dhulikhel Ward 4',
    sourceLabel: 'Included from Dhulikhel Community post',
  },
  categories: [
    'Roads & Public Infrastructure',
    'Drinking Water & Sanitation',
    'Public Transportation',
    'Municipal Services & Waste Management',
    'Electricity & Street Lighting',
    'Public Health & Environmental Hazards',
  ],
  authoritySuggestions: [
    'Department of Roads / Dhulikhel Municipality',
    'Dhulikhel Municipality Ward No. 4 Office',
    'Division Road Office, Bhaktapur/Kavre',
    'Nepal Water Supply Corporation (Kavre Branch)',
    'Nepal Electricity Authority (Dhulikhel Distribution Center)',
  ],
  defaultValues: {
    title: 'Road & Retaining Wall Repair Required',
    category: 'Roads & Public Infrastructure',
    authority: 'Department of Roads / Dhulikhel Municipality',
    province: 'Bagmati Province',
    districtMunicipality: 'Kavrepalanchok · Dhulikhel',
    ward: 'Ward 4',
    description: 'Retaining wall erosion and uneven asphalt patching along the Araniko Highway stretch near Dhulikhel Hospital turnoff (Ward 4) causing recurring single-lane congestion and safety risks for ambulances and commuters.',
    consentChecked: true,
  },
  checklist: [
    {
      id: 'check-jurisdiction',
      label: 'Ward & municipality extracted',
      isComplete: true,
    },
    {
      id: 'check-evidence',
      label: 'Photo evidence attached',
      isComplete: true,
    },
    {
      id: 'check-consent',
      label: 'User confirmation checked',
      isComplete: true,
    },
    {
      id: 'check-portal',
      label: 'Complete submission on portal',
      isComplete: false,
      isExternalLink: true,
    },
  ],
};
