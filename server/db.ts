import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'small_farmer' | 'medium_farmer' | 'agri_worker' | 'student' | 'agri_officer';
  district: string;
  taluk: string;
  village: string;
  preferredLanguage: 'en' | 'ta';
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: string;
}

export interface DatabaseSchema {
  users: StoredUser[];
  sessions: SessionRecord[];
  farms: Record<string, unknown>[];
  farm_locations: Record<string, unknown>[];
  weather_data: Record<string, unknown>[];
  weather_alerts: Record<string, unknown>[];
  market_prices: Record<string, unknown>[];
  soil_information: Record<string, unknown>[];
  crop_information: Record<string, unknown>[];
  image_analyses: Record<string, unknown>[];
  farmer_reports: Record<string, unknown>[];
  farmer_interviews: Record<string, unknown>[];
  empathy_maps: Record<string, unknown>[];
  identified_problems: Record<string, unknown>[];
  solutions: Record<string, unknown>[];
  farming_calendars: Record<string, unknown>[];
  saved_recommendations: Record<string, unknown>[];
  research_sources: Record<string, unknown>[];
  research_activity: Record<string, unknown>[];
}

export type CollectionName = Exclude<keyof DatabaseSchema, 'sessions'>;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'agripulse-db.json');

const EMPTY_DB: DatabaseSchema = {
  users: [],
  sessions: [],
  farms: [],
  farm_locations: [],
  weather_data: [],
  weather_alerts: [],
  market_prices: [],
  soil_information: [],
  crop_information: [],
  image_analyses: [],
  farmer_reports: [],
  farmer_interviews: [],
  empathy_maps: [],
  identified_problems: [],
  solutions: [],
  farming_calendars: [],
  saved_recommendations: [],
  research_sources: [
    {
      id: 'src-open-meteo',
      name: 'Open-Meteo Weather Forecast API',
      url: 'https://open-meteo.com/',
      dataType: 'Real-time weather & hourly/daily rainfall forecasts',
      verificationStatus: 'verified_live',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'src-osm',
      name: 'OpenStreetMap & Nominatim',
      url: 'https://www.openstreetmap.org/',
      dataType: 'Geospatial map tiles & Tamil Nadu geocoding',
      verificationStatus: 'verified_live',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'src-tnagmark',
      name: 'Tamil Nadu Agricultural Marketing (TNAgmark / Uzhavan)',
      url: 'https://www.tnagmark.tn.gov.in/',
      dataType: 'Official Tamil Nadu market directory & Uzhavar Sandhai reference',
      verificationStatus: 'tnau_reference',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'src-agmarknet',
      name: 'Agmarknet / data.gov.in Agricultural Commodity Prices',
      url: 'https://agmarknet.gov.in/',
      dataType: 'Daily commodity prices (live when DATA_GOV_IN_API_KEY is configured)',
      verificationStatus: 'tnau_reference',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'src-tnau',
      name: 'TNAU Agritech Portal – Agro-Climatic Zones',
      url: 'https://agritech.tnau.ac.in/',
      dataType: 'Regional Tamil Nadu district agro-climatic & crop reference',
      verificationStatus: 'tnau_reference',
      timestamp: new Date().toISOString(),
    },
  ],
  research_activity: [],
};

let dbCache: DatabaseSchema | null = null;

function ensureDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as Partial<DatabaseSchema>;
      dbCache = {
        ...EMPTY_DB,
        ...parsed,
        research_sources: parsed.research_sources?.length ? parsed.research_sources : EMPTY_DB.research_sources,
      };
      return dbCache;
    } catch {
      dbCache = structuredClone(EMPTY_DB);
    }
  } else {
    dbCache = structuredClone(EMPTY_DB);
  }
  persistDb();
  return dbCache;
}

function persistDb(): void {
  if (!dbCache) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbCache, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export function getDb(): DatabaseSchema {
  return ensureDb();
}

export function saveDb(): void {
  persistDb();
}

export function logActivity(action: string, module: string, details: string, userId = 'guest'): void {
  const db = ensureDb();
  db.research_activity.unshift({
    id: createId('act'),
    action,
    module,
    details,
    userId,
    timestamp: new Date().toISOString(),
  });
  if (db.research_activity.length > 100) {
    db.research_activity = db.research_activity.slice(0, 100);
  }
  persistDb();
}

export function getCollectionCounts(): Record<string, { total: number; live: number; sample: number }> {
  const db = ensureDb();
  const names: CollectionName[] = [
    'users',
    'farms',
    'farm_locations',
    'weather_data',
    'weather_alerts',
    'market_prices',
    'soil_information',
    'crop_information',
    'image_analyses',
    'farmer_reports',
    'farmer_interviews',
    'empathy_maps',
    'identified_problems',
    'solutions',
    'farming_calendars',
    'saved_recommendations',
    'research_sources',
    'research_activity',
  ];
  const counts: Record<string, { total: number; live: number; sample: number }> = {};
  for (const name of names) {
    const arr = db[name] as Array<{ isSample?: boolean }>;
    const sample = arr.filter((item) => Boolean(item.isSample)).length;
    counts[name] = {
      total: arr.length,
      live: arr.length - sample,
      sample,
    };
  }
  return counts;
}

export function seedDemoSampleData(userId: string): { seededCount: number } {
  const db = ensureDb();
  clearDemoSampleData();

  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // Sample Demo Farm Location (explicitly marked isSample: true)
  db.farm_locations.unshift({
    id: 'sample-loc-villupuram',
    userId,
    name: 'Sample Demo Plot — Vikravandi Paddy Field',
    district: 'Villupuram',
    taluk: 'Vikravandi',
    village: 'Mundiyampakkam',
    lat: 12.0124,
    lng: 79.5382,
    boundary: [
      { lat: 12.0131, lng: 79.5376 },
      { lat: 12.0131, lng: 79.5389 },
      { lat: 12.0119, lng: 79.5389 },
      { lat: 12.0119, lng: 79.5376 },
    ],
    areaSqMeters: 18940,
    areaAcres: 4.68,
    areaHectares: 1.89,
    source: 'Sample Demo Data (Map Boundary)',
    timestamp: now,
    isSample: true,
  });

  // Sample Demo Soil & Land Profile
  db.soil_information.unshift({
    id: 'sample-soil-villupuram',
    userId,
    district: 'Villupuram',
    taluk: 'Vikravandi',
    village: 'Mundiyampakkam',
    farmLocationName: 'Sample Demo Plot — Vikravandi Paddy Field',
    surveyNumber: '',
    landAreaAcres: 4.68,
    soilType: 'Red Sandy Loam',
    irrigationType: 'Borewell / Open Well',
    waterAvailability: 'moderate',
    previousCrop: 'Groundnut',
    currentCrop: 'Paddy',
    notes: 'Sample hackathon demonstration profile. Not an official revenue or soil lab record.',
    source: 'Sample Demo Data',
    timestamp: now,
    isSample: true,
  });

  // Sample Demo Market Prices (clearly marked sample_demo so never confused with live Agmarknet feed)
  const sampleMarkets = [
    {
      id: 'sample-mkt-1',
      crop: 'Paddy',
      variety: 'ADT-37 / Samba',
      district: 'Villupuram',
      market: 'Villupuram Regulated Market',
      minPrice: 2040,
      maxPrice: 2320,
      modalPrice: 2210,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-mkt-2',
      crop: 'Paddy',
      variety: 'Ponni',
      district: 'Villupuram',
      market: 'Tindivanam Regulated Market',
      minPrice: 2150,
      maxPrice: 2440,
      modalPrice: 2340,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-mkt-3',
      crop: 'Paddy',
      variety: 'CR-1009',
      district: 'Thanjavur',
      market: 'Kumbakonam Regulated Market',
      minPrice: 2080,
      maxPrice: 2380,
      modalPrice: 2260,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-mkt-4',
      crop: 'Groundnut',
      variety: 'TMV-7',
      district: 'Villupuram',
      market: 'Tindivanam Regulated Market',
      minPrice: 5900,
      maxPrice: 6650,
      modalPrice: 6320,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-mkt-5',
      crop: 'Small Onion',
      variety: 'Local Shallot',
      district: 'Dindigul',
      market: 'Oddanchatram Vegetable Market',
      minPrice: 3200,
      maxPrice: 4100,
      modalPrice: 3750,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-mkt-6',
      crop: 'Turmeric',
      variety: 'Erode Finger',
      district: 'Erode',
      market: 'Erode Turmeric Regulated Market',
      minPrice: 12400,
      maxPrice: 14800,
      modalPrice: 13650,
      unit: 'INR / Quintal',
      date: today,
      source: 'Sample Demo Data (Not Live Feed)',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: 'sample_demo',
      timestamp: now,
      isSample: true,
    },
  ];
  db.market_prices.unshift(...sampleMarkets);

  // Sample Demo Community Farmer Reports
  const sampleReports = [
    {
      id: 'sample-rep-1',
      userId,
      reporterLabel: 'Sample Farmer A (Demo)',
      category: 'rain_damage',
      title: 'Standing water in low-lying paddy nursery after evening rain',
      description: 'Drainage channels along the northern bund are blocked, causing 12 hours of stagnation in young Samba paddy seedlings.',
      district: 'Villupuram',
      village: 'Mundiyampakkam',
      crop: 'Paddy',
      lat: 12.0124,
      lng: 79.5382,
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-rep-2',
      userId,
      reporterLabel: 'Sample Farmer B (Demo)',
      category: 'crop_disease',
      title: 'Brown oval spots spreading on paddy leaf blades',
      description: 'Noticed brown spots with pale margins across two acres after high humidity mornings; unsure whether fungal blast or brown spot.',
      district: 'Thanjavur',
      village: 'Papanasam',
      crop: 'Paddy',
      lat: 10.9254,
      lng: 79.2683,
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-rep-3',
      userId,
      reporterLabel: 'Sample Farmer C (Demo)',
      category: 'market_price',
      title: 'Wide price gap between village broker and regulated market',
      description: 'Local traders offered 18% below Tindivanam regulated market rates because we did not know the morning mandi quote before loading.',
      district: 'Villupuram',
      village: 'Gingee',
      crop: 'Groundnut',
      lat: 12.2504,
      lng: 79.4173,
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-rep-4',
      userId,
      reporterLabel: 'Sample Farmer D (Demo)',
      category: 'water_shortage',
      title: 'Borewell recharge drop forcing irregular irrigation timing',
      description: 'Three-phase power schedules plus uncertain rain forecasts make it hard to decide whether to run pumps before possible rain.',
      district: 'Erode',
      village: 'Gobichettipalayam',
      crop: 'Turmeric',
      lat: 11.4549,
      lng: 77.4422,
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
  ];
  db.farmer_reports.unshift(...sampleReports);

  // Sample Demo Farmer Interviews (clearly marked Sample Demo Interview)
  const sampleInterviews = [
    {
      id: 'sample-int-1',
      userId,
      farmerNameOrId: 'Sample Interviewee #1 (Demo)',
      district: 'Villupuram',
      village: 'Vikravandi',
      farmSizeAcres: 3.5,
      crop: 'Paddy',
      mainProblem: 'Unexpected rainfall timing causing wasted irrigation & fertilizer runoff',
      answers: {
        dailyChallenges: 'Checking borewell water level at 5 AM and deciding whether to irrigate or apply urea without knowing if afternoon rain will arrive.',
        weatherAndWaterImpact: 'Last season heavy rain hit 4 hours after top-dressing fertilizer, washing nutrients away and flooding lower plots.',
        marketExperience: 'We mostly rely on local commission agents because checking multiple market prices takes phone calls and travel.',
        informationSources: 'Neighbouring farmers, local agro-input shops, and occasional Tamil TV weather bulletins covering only district capitals.',
        hopesAndNeeds: 'Simple Tamil rain warning for my exact village and clear advice on whether to skip pumping water today.',
      },
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-int-2',
      userId,
      farmerNameOrId: 'Sample Interviewee #2 (Demo)',
      district: 'Thanjavur',
      village: 'Orathanadu',
      farmSizeAcres: 5.0,
      crop: 'Paddy & Black Gram',
      mainProblem: 'Delayed identification of leaf diseases leading to overuse of pesticides',
      answers: {
        dailyChallenges: 'Spotting early leaf spots or stem borer damage before it spreads across the whole plot.',
        weatherAndWaterImpact: 'High morning humidity after overcast days triggers rapid fungal leaf spotting.',
        marketExperience: 'Direct procurement centres have queues; knowing alternate nearby market rates would help plan harvest transport.',
        informationSources: 'Pesticide dealer recommendations and WhatsApp forwards, though advice often contradicts itself.',
        hopesAndNeeds: 'Take a phone photo of a sick leaf and get honest guidance on what it might be and when to visit the agricultural officer.',
      },
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
    {
      id: 'sample-int-3',
      userId,
      farmerNameOrId: 'Sample Interviewee #3 (Demo)',
      district: 'Erode',
      village: 'Bhavani',
      farmSizeAcres: 2.2,
      crop: 'Turmeric & Banana',
      mainProblem: 'Lack of soil clarity and difficulty comparing nearby regulated markets',
      answers: {
        dailyChallenges: 'Balancing input fertilizer expenses without knowing exact soil nutrient balance or upcoming market rates.',
        weatherAndWaterImpact: 'Strong winds damage banana bunches and sudden heat spikes dry out shallow roots.',
        marketExperience: 'Transporting produce to Erode market costs extra; knowing lowest vs highest mandi quotes ahead of time prevents losses.',
        informationSources: 'Fellow growers in the village cooperative and occasional visits to the block agriculture office.',
        hopesAndNeeds: 'One clean Tamil app that keeps my farm details, calendar reminders, and official soil testing portal links together.',
      },
      date: today,
      source: 'Sample Demo Data',
      timestamp: now,
      isSample: true,
    },
  ];
  db.farmer_interviews.unshift(...sampleInterviews);

  logActivity('Seeded Demo Dataset', 'Demo Mode', 'Loaded clearly labelled sample data for 14-step hackathon walkthrough.', userId);
  persistDb();
  return { seededCount: 1 + 1 + sampleMarkets.length + sampleReports.length + sampleInterviews.length };
}

export function clearDemoSampleData(): { removedCount: number } {
  const db = ensureDb();
  const keys: CollectionName[] = [
    'farms',
    'farm_locations',
    'weather_data',
    'weather_alerts',
    'market_prices',
    'soil_information',
    'crop_information',
    'image_analyses',
    'farmer_reports',
    'farmer_interviews',
    'empathy_maps',
    'identified_problems',
    'solutions',
    'farming_calendars',
    'saved_recommendations',
  ];
  let removedCount = 0;
  for (const key of keys) {
    const arr = db[key] as Array<{ isSample?: boolean }>;
    const before = arr.length;
    (db[key] as Array<{ isSample?: boolean }>) = arr.filter((item) => !item.isSample);
    removedCount += before - db[key].length;
  }
  persistDb();
  return { removedCount };
}
