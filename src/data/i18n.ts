import { Language, NavModuleId } from '../types';

export const NAV_LABELS: Record<
  NavModuleId,
  { en: string; ta: string; group: 'core' | 'marketplace' | 'ai' | 'hackathon' | 'system' }
> = {
  dashboard: { en: 'Dashboard', ta: 'முகப்பு பலகை', group: 'core' },
  map: { en: 'Farm Map', ta: 'பண்ணை வரைபடம்', group: 'core' },
  weather: { en: 'Weather & Rain Alerts', ta: 'வானிலை & மழை எச்சரிக்கை', group: 'core' },
  markets: { en: 'Market Prices', ta: 'சந்தை விலைகள்', group: 'core' },
  land: { en: 'Land & Soil', ta: 'நிலம் & மண் தகவல்', group: 'core' },
  equipment: { en: 'Tractor & Equipment Rental', ta: 'டிராக்டர் & கருவி வாடகை', group: 'marketplace' },
  seeds: { en: 'Seeds Marketplace', ta: 'விதைகள் சந்தை', group: 'marketplace' },
  products: { en: 'Agri Products Market', ta: 'வேளாண் விளைபொருட்கள்', group: 'marketplace' },
  'photo-ai': { en: 'AI Photo Analysis', ta: 'AI புகைப்பட ஆய்வு', group: 'ai' },
  crops: { en: 'Crop Recommendations', ta: 'பயிர் பரிந்துரை', group: 'ai' },
  irrigation: { en: 'Irrigation Advisor', ta: 'நீர்ப்பாசன ஆலோசகர்', group: 'ai' },
  calendar: { en: 'Farming Calendar', ta: 'விவசாய நாட்காட்டி', group: 'ai' },
  assistant: { en: 'AI Farm Assistant', ta: 'AI விவசாய உதவியாளர்', group: 'ai' },
  community: { en: 'Farmer Community', ta: 'விவசாயிகள் புகார்கள்', group: 'hackathon' },
  empathy: { en: 'Empathy Map', ta: 'பரிவு வரைபடம்', group: 'hackathon' },
  problems: { en: 'Problem Intelligence', ta: 'பிரச்சனை பகுப்பாய்வு', group: 'hackathon' },
  solutions: { en: 'AI Solutions', ta: 'AI தீர்வுகள்', group: 'hackathon' },
  reports: { en: 'Reports', ta: 'அறிக்கைகள் (PDF)', group: 'system' },
  settings: { en: 'Settings & Status', ta: 'அமைப்புகள் & நிலை', group: 'system' },
};

export const GROUP_LABELS: Record<'core' | 'marketplace' | 'ai' | 'hackathon' | 'system', { en: string; ta: string }> = {
  core: { en: 'Field Intelligence', ta: 'களத் தகவல்' },
  marketplace: { en: 'Marketplace & Rentals', ta: 'சந்தை & வாடகை' },
  ai: { en: 'AI Agronomy', ta: 'AI வேளாண் ஆலோசனை' },
  hackathon: { en: 'Farmer Research & Design', ta: 'ஆராய்ச்சி & வடிவமைப்பு' },
  system: { en: 'Outputs & Integration', ta: 'அறிக்கை & அமைப்பு' },
};

export const UI_TEXT = {
  brand: { en: 'Uzhavan Connect', ta: 'உழவன் கனெக்ட்' },
  tagline: {
    en: 'From Land Data to Smart Farming Decisions.',
    ta: 'நிலத் தரவிலிருந்து ஸ்மார்ட் விவசாய முடிவுகளுக்கு.',
  },
  demoMode: { en: 'Demo Walkthrough', ta: 'நேரடி செயல்முறை' },
  selectDistrict: { en: 'District', ta: 'மாவட்டம்' },
  dataUnavailable: {
    en: 'Data currently unavailable from the connected source.',
    ta: 'இணைக்கப்பட்ட மூலத்திலிருந்து தரவு தற்போது கிடைக்கவில்லை.',
  },
  officialLandUnavailable: {
    en: 'Official data for this location is not available through the current integration.',
    ta: 'தற்போதைய இணைப்பு மூலம் இந்த இடத்திற்கான அதிகாரப்பூர்வ தரவு கிடைக்கவில்லை.',
  },
  rainAlertTitle: { en: 'RAIN ALERT', ta: 'மழை எச்சரிக்கை' },
  rainAlertBody: {
    en: 'Rain is expected in your selected farming location. Check drainage and consider postponing irrigation.',
    ta: 'நீங்கள் தேர்ந்தெடுத்த விவசாயப் பகுதியில் மழை எதிர்பார்க்கப்படுகிறது. வடிகால் வசதியைச் சரிபார்த்து நீர்ப்பாசனத்தை ஒத்திவைக்கவும்.',
  },
  sourceLabel: { en: 'Source', ta: 'ஆதாரம்' },
  updatedLabel: { en: 'Updated', ta: 'புதுப்பிப்பு' },
  sampleDataTag: { en: 'Sample Demo Data', ta: 'மாதிரி தரவு' },
  liveDataTag: { en: 'Live Data', ta: 'நேரடி தரவு' },
  generateHackathonReport: { en: 'Generate Hackathon Report', ta: 'ஹேக்கத்தான் அறிக்கை உருவாக்கு' },
  refreshWeather: { en: 'Refresh Live Weather', ta: 'வானிலை புதுப்பி' },
  saveLocation: { en: 'Save Farm Location', ta: 'பண்ணை இடத்தைச் சேமி' },
};

export function t(key: keyof typeof UI_TEXT, lang: Language): string {
  return UI_TEXT[key][lang];
}
