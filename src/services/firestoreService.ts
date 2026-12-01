import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CalendarTask,
  EmpathyMapRecord,
  FarmerInterviewRecord,
  FarmerReportRecord,
  FarmerUser,
  FarmingCalendarRecord,
  FarmLocationRecord,
  IdentifiedProblemRecord,
  LandSoilProfile,
  Language,
  MarketPriceRecord,
  PhotoAnalysisResult,
  SavedCropRecommendation,
  SolutionRecord,
  StoredWeatherAlertRecord,
  WeatherAlertItem,
  WeatherHistoryRecord,
  WeatherPayload,
} from '../types';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const s = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  const safe = s || fallback;
  return safe.length > maxLen ? safe.slice(0, maxLen) : safe;
}

function clampList(values: unknown, maxItems: number, maxItemLen = 300): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((v) => clampStr(v, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function sortByTimestampDesc<T extends { timestamp?: string; fetchedAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = new Date(a.timestamp || a.fetchedAt || 0).getTime();
    const tb = new Date(b.timestamp || b.fetchedAt || 0).getTime();
    return tb - ta;
  });
}

// =========================================================================
// 1. USERS COLLECTION (users/{userId})
// =========================================================================

export async function ensureUserProfile(
  firebaseUser: User,
  defaults?: { district?: string; preferredLanguage?: Language }
): Promise<FarmerUser> {
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        id: d.userId || firebaseUser.uid,
        name: d.name || firebaseUser.displayName || 'Tamil Nadu Farmer',
        phone: d.phone || '',
        email: d.email || firebaseUser.email || '',
        role: d.role || 'small_farmer',
        district: d.district || 'Villupuram',
        taluk: d.taluk || '',
        village: d.village || '',
        preferredLanguage: d.preferredLanguage === 'ta' ? 'ta' : 'en',
        createdAt: toIso(d.createdAt),
      };
    }

    const payload = {
      userId: firebaseUser.uid,
      name: clampStr(firebaseUser.displayName || firebaseUser.email?.split('@')[0], 120, 'Tamil Nadu Farmer'),
      phone: clampStr(firebaseUser.phoneNumber || '', 32),
      email: clampStr(firebaseUser.email || 'farmer@agripulse.local', 200, 'farmer@agripulse.local'),
      preferredLanguage: (defaults?.preferredLanguage === 'ta' ? 'ta' : 'en') as Language,
      district: clampStr(defaults?.district || 'Villupuram', 80, 'Villupuram'),
      taluk: '',
      village: '',
      role: 'small_farmer' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: payload.userId,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      role: payload.role,
      district: payload.district,
      taluk: payload.taluk,
      village: payload.village,
      preferredLanguage: payload.preferredLanguage,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
    throw err;
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    name?: string;
    phone?: string;
    preferredLanguage?: Language;
    district?: string;
    taluk?: string;
    village?: string;
    role?: FarmerUser['role'];
  }
): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.name !== undefined) payload.name = clampStr(updates.name, 120, 'Farmer');
    if (updates.phone !== undefined) payload.phone = clampStr(updates.phone, 32);
    if (updates.preferredLanguage !== undefined) {
      payload.preferredLanguage = updates.preferredLanguage === 'ta' ? 'ta' : 'en';
    }
    if (updates.district !== undefined) payload.district = clampStr(updates.district, 80, 'Villupuram');
    if (updates.taluk !== undefined) payload.taluk = clampStr(updates.taluk, 80);
    if (updates.village !== undefined) payload.village = clampStr(updates.village, 120);
    if (updates.role !== undefined) payload.role = updates.role;
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    throw err;
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (user: FarmerUser | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        id: d.userId || uid,
        name: d.name || 'Farmer',
        phone: d.phone || '',
        email: d.email || '',
        role: d.role || 'small_farmer',
        district: d.district || 'Villupuram',
        taluk: d.taluk || '',
        village: d.village || '',
        preferredLanguage: d.preferredLanguage === 'ta' ? 'ta' : 'en',
        createdAt: toIso(d.createdAt),
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      onError?.(err);
    }
  );
}

// =========================================================================
// 2. FARMS COLLECTION (farms/{farmId}) — unified map locations & soil data
// =========================================================================

export async function createFarmRecord(
  uid: string,
  input: {
    farmName: string;
    district: string;
    taluk?: string;
    village?: string;
    latitude: number;
    longitude: number;
    boundary?: Array<{ lat: number; lng: number }>;
    farmArea?: number;
    areaUnit?: 'acres' | 'hectares' | 'sq_meters';
    areaSqMeters?: number;
    areaHectares?: number;
    soilType?: string;
    waterSource?: string;
    irrigationType?: string;
    waterAvailability?: 'abundant' | 'moderate' | 'scarce' | 'rainfed_only';
    previousCrop?: string;
    currentCrop?: string;
    surveyNumber?: string;
    notes?: string;
    source?: string;
    isSample?: boolean;
  }
): Promise<FarmLocationRecord> {
  const farmId = makeDocId('farm');
  const ref = doc(db, 'farms', farmId);
  const payload = {
    farmId,
    userId: uid,
    farmName: clampStr(input.farmName, 140, `${input.district} Farm`),
    district: clampStr(input.district, 80, 'Villupuram'),
    taluk: clampStr(input.taluk || '', 80),
    village: clampStr(input.village || '', 120),
    latitude: Number(input.latitude),
    longitude: Number(input.longitude),
    boundary: Array.isArray(input.boundary) ? input.boundary.slice(0, 100) : [],
    farmArea: Number(input.farmArea ?? 0),
    areaUnit: input.areaUnit || 'acres',
    areaSqMeters: Number(input.areaSqMeters ?? 0),
    areaHectares: Number(input.areaHectares ?? 0),
    soilType: clampStr(input.soilType || '', 100),
    waterSource: clampStr(input.waterSource || '', 100),
    irrigationType: clampStr(input.irrigationType || '', 100),
    waterAvailability: input.waterAvailability || 'moderate',
    previousCrop: clampStr(input.previousCrop || '', 80),
    currentCrop: clampStr(input.currentCrop || '', 80),
    surveyNumber: clampStr(input.surveyNumber || '', 60),
    notes: clampStr(input.notes || '', 1000),
    source: clampStr(input.source || 'Farmer Map Pin / Land Profile', 120),
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return {
      id: farmId,
      userId: uid,
      name: payload.farmName,
      district: payload.district,
      taluk: payload.taluk,
      village: payload.village,
      lat: payload.latitude,
      lng: payload.longitude,
      boundary: payload.boundary,
      areaSqMeters: payload.areaSqMeters,
      areaAcres: payload.farmArea,
      areaHectares: payload.areaHectares,
      source: payload.source,
      timestamp: new Date().toISOString(),
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farms/${farmId}`);
    throw err;
  }
}

export async function deleteFarmRecord(farmId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'farms', farmId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `farms/${farmId}`);
    throw err;
  }
}

export function subscribeFarms(
  uid: string,
  onData: (farms: FarmLocationRecord[], soilProfiles: LandSoilProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'farms'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const locations: FarmLocationRecord[] = [];
      const soils: LandSoilProfile[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const ts = toIso(d.updatedAt || d.createdAt);
        locations.push({
          id: d.farmId || docSnap.id,
          userId: d.userId,
          name: d.farmName || 'Saved Farm',
          district: d.district || 'Villupuram',
          taluk: d.taluk || '',
          village: d.village || '',
          lat: Number(d.latitude || 11.9401),
          lng: Number(d.longitude || 79.4861),
          boundary: Array.isArray(d.boundary) ? d.boundary : [],
          areaSqMeters: Number(d.areaSqMeters || 0),
          areaAcres: Number(d.farmArea || 0),
          areaHectares: Number(d.areaHectares || 0),
          source: d.source || 'Cloud Firestore',
          timestamp: ts,
          isSample: Boolean(d.isSample),
        });

        if (d.soilType) {
          soils.push({
            id: d.farmId || docSnap.id,
            userId: d.userId,
            district: d.district || 'Villupuram',
            taluk: d.taluk || '',
            village: d.village || '',
            farmLocationName: d.farmName || 'Saved Farm',
            surveyNumber: d.surveyNumber || '',
            landAreaAcres: Number(d.farmArea || 0),
            soilType: d.soilType,
            irrigationType: d.irrigationType || d.waterSource || 'Borewell / Open Well',
            waterAvailability: d.waterAvailability || 'moderate',
            previousCrop: d.previousCrop || '',
            currentCrop: d.currentCrop || '',
            notes: d.notes || '',
            source: d.source || 'Farmer-Entered Land & Soil Profile',
            timestamp: ts,
            isSample: Boolean(d.isSample),
          });
        }
      });
      onData(sortByTimestampDesc(locations), sortByTimestampDesc(soils));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'farms');
      onError?.(err);
    }
  );
}

// =========================================================================
// 3 & 4. WEATHER RECORDS & WEATHER ALERTS
// =========================================================================

export async function saveWeatherSnapshotToFirestore(
  uid: string,
  farmId: string,
  weather: WeatherPayload
): Promise<void> {
  const recordId = makeDocId('wrec');
  const next24h = weather.hourly.slice(0, 24);
  const maxRainProb = Math.max(0, ...next24h.map((h) => h.rainProbabilityPct));

  const payload = {
    recordId,
    userId: uid,
    farmId: clampStr(farmId || weather.district, 128, 'district_default'),
    district: clampStr(weather.district, 80, 'Villupuram'),
    location: clampStr(weather.location, 160, 'Tamil Nadu'),
    latitude: Number(weather.lat),
    longitude: Number(weather.lng),
    temperature: Number(weather.current.temperatureC),
    humidity: Number(weather.current.humidityPct),
    rainfall: Number(weather.current.rainMm),
    rainProbability: Number(maxRainProb),
    windSpeed: Number(weather.current.windSpeedKmh),
    weatherCondition: clampStr(weather.current.conditionLabelEn, 120, 'Observed'),
    weatherConditionTa: clampStr(weather.current.conditionLabelTa, 160, ''),
    forecastDate: clampStr(weather.daily[0]?.date || new Date().toISOString().slice(0, 10), 40),
    source: clampStr(weather.source, 120, 'Open-Meteo Live Weather API'),
    sourceUrl: clampStr(weather.sourceUrl, 240, 'https://open-meteo.com/'),
    fetchedAt: clampStr(weather.fetchedAt, 64, new Date().toISOString()),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'weather_records', recordId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `weather_records/${recordId}`);
  }
}

export async function saveWeatherAlertsToFirestore(
  uid: string,
  farmId: string,
  alerts: WeatherAlertItem[]
): Promise<void> {
  if (!alerts.length) return;
  try {
    // Deduplicate against alerts already saved by this user in the last 30 minutes
    const existingSnap = await getDocs(
      query(collection(db, 'weather_alerts'), where('userId', '==', uid))
    );
    const recentKeys = new Set<string>();
    const cutoff = Date.now() - 30 * 60 * 1000;
    existingSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const t = new Date(toIso(d.createdAt)).getTime();
      if (t >= cutoff) {
        recentKeys.add(`${d.district}::${d.alertType}`);
      }
    });

    for (const alert of alerts) {
      const key = `${alert.district}::${alert.category}`;
      if (recentKeys.has(key)) continue;
      recentKeys.add(key);

      const alertId = makeDocId('walert');
      await setDoc(doc(db, 'weather_alerts', alertId), {
        alertId,
        userId: uid,
        farmId: clampStr(farmId || alert.district, 128, 'district_default'),
        alertType: clampStr(alert.category, 60, 'moderate_rain'),
        alertTitle: clampStr(alert.titleEn, 180, 'Weather Alert'),
        alertTitleTa: clampStr(alert.titleTa, 220, ''),
        alertDescription: clampStr(alert.messageEn, 800, 'Weather alert detected.'),
        alertDescriptionTa: clampStr(alert.messageTa, 1000, ''),
        metricSummary: clampStr(alert.metricSummary, 200, ''),
        severity: alert.severity === 'high' || alert.severity === 'low' ? alert.severity : 'medium',
        location: clampStr(alert.location, 160, alert.district),
        district: clampStr(alert.district, 80, 'Villupuram'),
        source: clampStr(alert.source, 120, 'Open-Meteo'),
        sourceUrl: clampStr(alert.sourceUrl, 240, 'https://open-meteo.com/'),
        status: 'active',
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'weather_alerts');
  }
}

export async function acknowledgeWeatherAlert(
  alertId: string,
  nextStatus: 'acknowledged' | 'resolved'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'weather_alerts', alertId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `weather_alerts/${alertId}`);
    throw err;
  }
}

export function subscribeWeatherRecords(
  uid: string,
  onData: (records: WeatherHistoryRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'weather_records'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: WeatherHistoryRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.recordId || docSnap.id,
          farmId: d.farmId || '',
          district: d.district || '',
          location: d.location || d.district || '',
          latitude: Number(d.latitude || 0),
          longitude: Number(d.longitude || 0),
          temperature: Number(d.temperature || 0),
          humidity: Number(d.humidity || 0),
          rainfall: Number(d.rainfall || 0),
          rainProbability: Number(d.rainProbability || 0),
          windSpeed: Number(d.windSpeed || 0),
          weatherCondition: d.weatherCondition || '',
          forecastDate: d.forecastDate || '',
          source: d.source || 'Open-Meteo',
          fetchedAt: d.fetchedAt || toIso(d.createdAt),
        });
      });
      onData(sortByTimestampDesc(items).slice(0, 30));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'weather_records')
  );
}

export function subscribeWeatherAlerts(
  uid: string,
  onData: (alerts: StoredWeatherAlertRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'weather_alerts'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: StoredWeatherAlertRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.alertId || docSnap.id,
          userId: d.userId,
          farmId: d.farmId || '',
          location: d.location || d.district || '',
          district: d.district || '',
          category: d.alertType || 'moderate_rain',
          severity: d.severity || 'medium',
          titleEn: d.alertTitle || 'Weather Alert',
          titleTa: d.alertTitleTa || d.alertTitle || '',
          messageEn: d.alertDescription || '',
          messageTa: d.alertDescriptionTa || d.alertDescription || '',
          metricSummary: d.metricSummary || '',
          source: d.source || 'Open-Meteo',
          sourceUrl: d.sourceUrl || 'https://open-meteo.com/',
          status: d.status || 'active',
          timestamp: toIso(d.createdAt),
        });
      });
      onData(sortByTimestampDesc(items).slice(0, 40));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'weather_alerts')
  );
}

// =========================================================================
// 5. MARKET PRICES COLLECTION (market_prices/{priceId})
// =========================================================================

export async function createMarketPriceRecord(
  uid: string,
  input: {
    cropName: string;
    variety?: string;
    marketName: string;
    district: string;
    minimumPrice: number;
    maximumPrice: number;
    modalPrice: number;
    unit?: string;
    date?: string;
    source?: string;
    sourceUrl?: string;
    verificationStatus?: 'verified_live' | 'farmer_submitted' | 'sample_demo';
    isSample?: boolean;
  }
): Promise<MarketPriceRecord> {
  const priceId = makeDocId('mkt');
  const fetchedAt = new Date().toISOString();
  const payload = {
    priceId,
    userId: uid,
    cropName: clampStr(input.cropName, 100, 'Paddy'),
    variety: clampStr(input.variety || 'Standard', 100, 'Standard'),
    marketName: clampStr(input.marketName, 160, `${input.district} Market`),
    district: clampStr(input.district, 80, 'Villupuram'),
    minimumPrice: Math.max(0, Number(input.minimumPrice || input.modalPrice || 0)),
    maximumPrice: Math.max(0, Number(input.maximumPrice || input.modalPrice || 0)),
    modalPrice: Math.max(0, Number(input.modalPrice || 0)),
    unit: clampStr(input.unit || 'INR / Quintal', 40),
    date: clampStr(input.date || new Date().toISOString().slice(0, 10), 32),
    source: clampStr(input.source || 'Farmer-Submitted Local Market Entry', 160),
    sourceUrl: clampStr(input.sourceUrl || 'https://www.tnagmark.tn.gov.in/', 240),
    verificationStatus: input.verificationStatus || 'farmer_submitted',
    isSample: Boolean(input.isSample),
    fetchedAt,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'market_prices', priceId), payload);
    return {
      id: priceId,
      userId: uid,
      crop: payload.cropName,
      variety: payload.variety,
      district: payload.district,
      market: payload.marketName,
      minPrice: payload.minimumPrice,
      maxPrice: payload.maximumPrice,
      modalPrice: payload.modalPrice,
      unit: payload.unit,
      date: payload.date,
      source: payload.source,
      sourceUrl: payload.sourceUrl,
      verificationStatus: payload.verificationStatus,
      timestamp: fetchedAt,
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `market_prices/${priceId}`);
    throw err;
  }
}

export function subscribeMarketPrices(
  onData: (prices: MarketPriceRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  // Matches `allow list: if isVerifiedUser() && existing().verificationStatus in [...]`
  const q = query(
    collection(db, 'market_prices'),
    where('verificationStatus', 'in', ['verified_live', 'farmer_submitted', 'sample_demo'])
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: MarketPriceRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.priceId || docSnap.id,
          userId: d.userId,
          crop: d.cropName || '',
          variety: d.variety || 'Standard',
          district: d.district || '',
          market: d.marketName || '',
          minPrice: Number(d.minimumPrice || 0),
          maxPrice: Number(d.maximumPrice || 0),
          modalPrice: Number(d.modalPrice || 0),
          unit: d.unit || 'INR / Quintal',
          date: d.date || '',
          source: d.source || 'Cloud Firestore',
          sourceUrl: d.sourceUrl || 'https://www.tnagmark.tn.gov.in/',
          verificationStatus: d.verificationStatus || 'farmer_submitted',
          timestamp: d.fetchedAt || toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'market_prices');
      onError?.(err);
    }
  );
}

// =========================================================================
// 6. CROP ANALYSES COLLECTION (crop_analyses/{analysisId})
// =========================================================================

export async function saveCropAnalysisRecord(
  uid: string,
  input: {
    farmId: string;
    imageUrl: string;
    imageType: PhotoAnalysisResult['category'];
    district: string;
    language: Language;
    fileName: string;
    possibleCrop: string;
    visibleSymptoms: string[];
    possibleDiseaseOrPest: string;
    observations: string[];
    confidenceLevel: string;
    possibleCauses: string[];
    recommendedNextSteps: string[];
    preventionSuggestions: string[];
    expertConfirmationRecommended: boolean;
    expertConfirmationReason: string;
    soilLabTestingNotice?: string;
    disclaimer: string;
    source?: string;
    isSample?: boolean;
  }
): Promise<PhotoAnalysisResult> {
  const analysisId = makeDocId('ca');
  const aiSummary = clampStr(
    `${input.possibleDiseaseOrPest}. ${input.observations.join(' ')}`,
    4000,
    'AI visual crop triage completed.'
  );
  const payload = {
    analysisId,
    userId: uid,
    farmId: clampStr(input.farmId || input.district, 128, 'district_default'),
    imageUrl: clampStr(input.imageUrl, 180000, 'image-not-stored'),
    imageType: clampStr(input.imageType, 40, 'crop_leaf'),
    district: clampStr(input.district, 80, 'Villupuram'),
    language: input.language === 'ta' ? 'ta' : 'en',
    fileName: clampStr(input.fileName, 160, 'photo.jpg'),
    cropName: clampStr(input.possibleCrop, 120, 'Unconfirmed Crop'),
    detectedSymptoms: clampList(input.visibleSymptoms, 20, 240),
    possibleProblems: [clampStr(input.possibleDiseaseOrPest, 240, 'Visual triage needed')],
    observations: clampList(input.observations, 20, 240),
    confidence: clampStr(input.confidenceLevel, 80, 'Moderate'),
    possibleCauses: clampList(input.possibleCauses, 20, 240),
    recommendations: clampList(input.recommendedNextSteps, 20, 260),
    preventionSuggestions: clampList(input.preventionSuggestions, 20, 260),
    expertConsultationRecommended: Boolean(input.expertConfirmationRecommended),
    expertConfirmationReason: clampStr(input.expertConfirmationReason, 800, ''),
    soilLabTestingNotice: clampStr(input.soilLabTestingNotice || '', 800),
    limitations: clampStr(input.disclaimer, 800, 'Visual estimate only — confirm with local Agricultural Officer.'),
    aiAnalysis: aiSummary,
    source: clampStr(input.source || 'Google Gemini Vision (gemini-4-hydrogen)', 120),
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'crop_analyses', analysisId), payload);
    return {
      id: analysisId,
      userId: uid,
      category: input.imageType,
      district: payload.district,
      language: input.language,
      imageDataUrl: payload.imageUrl,
      fileName: payload.fileName,
      observations: payload.observations,
      possibleCrop: payload.cropName,
      visibleSymptoms: payload.detectedSymptoms,
      possibleDiseaseOrPest: payload.possibleProblems[0],
      confidenceLevel: payload.confidence,
      possibleCauses: payload.possibleCauses,
      recommendedNextSteps: payload.recommendations,
      preventionSuggestions: payload.preventionSuggestions,
      expertConfirmationRecommended: payload.expertConsultationRecommended,
      expertConfirmationReason: payload.expertConfirmationReason,
      soilLabTestingNotice: payload.soilLabTestingNotice || undefined,
      disclaimer: payload.limitations,
      source: payload.source,
      timestamp: new Date().toISOString(),
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `crop_analyses/${analysisId}`);
    throw err;
  }
}

export function subscribeCropAnalyses(
  uid: string,
  onData: (analyses: PhotoAnalysisResult[]) => void
): Unsubscribe {
  const q = query(collection(db, 'crop_analyses'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: PhotoAnalysisResult[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.analysisId || docSnap.id,
          userId: d.userId,
          category: d.imageType || 'crop_leaf',
          district: d.district || 'Villupuram',
          language: d.language === 'ta' ? 'ta' : 'en',
          imageDataUrl: d.imageUrl || '',
          fileName: d.fileName || 'photo.jpg',
          observations: Array.isArray(d.observations) ? d.observations : [],
          possibleCrop: d.cropName || 'Crop',
          visibleSymptoms: Array.isArray(d.detectedSymptoms) ? d.detectedSymptoms : [],
          possibleDiseaseOrPest:
            Array.isArray(d.possibleProblems) && d.possibleProblems[0]
              ? d.possibleProblems[0]
              : d.aiAnalysis || 'Visual review',
          confidenceLevel: d.confidence || 'Moderate',
          possibleCauses: Array.isArray(d.possibleCauses) ? d.possibleCauses : [],
          recommendedNextSteps: Array.isArray(d.recommendations) ? d.recommendations : [],
          preventionSuggestions: Array.isArray(d.preventionSuggestions) ? d.preventionSuggestions : [],
          expertConfirmationRecommended: Boolean(d.expertConsultationRecommended),
          expertConfirmationReason: d.expertConfirmationReason || '',
          soilLabTestingNotice: d.soilLabTestingNotice || undefined,
          disclaimer: d.limitations || 'AI visual assessment only.',
          source: d.source || 'Google Gemini Vision',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'crop_analyses')
  );
}

// =========================================================================
// 7. FARMER REPORTS COLLECTION (farmer_reports/{reportId})
// =========================================================================

export async function createFarmerReport(
  uid: string,
  input: {
    reporterLabel: string;
    title: string;
    district: string;
    village?: string;
    latitude?: number;
    longitude?: number;
    cropName: string;
    problemCategory: FarmerReportRecord['category'];
    description: string;
    imageUrl?: string;
    date?: string;
    isSample?: boolean;
  }
): Promise<FarmerReportRecord> {
  const reportId = makeDocId('rep');
  const payload: Record<string, unknown> = {
    reportId,
    userId: uid,
    reporterLabel: clampStr(input.reporterLabel, 100, 'Tamil Nadu Farmer'),
    title: clampStr(input.title, 200, `${input.cropName} Field Issue`),
    district: clampStr(input.district, 80, 'Villupuram'),
    village: clampStr(input.village || '', 120),
    cropName: clampStr(input.cropName, 80, 'Paddy'),
    problemCategory: clampStr(input.problemCategory, 60, 'other'),
    description: clampStr(input.description, 2000, 'Field issue reported.'),
    date: clampStr(input.date || new Date().toISOString().slice(0, 10), 32),
    status: 'open',
    source: input.isSample ? 'Sample Demo Farmer Report' : 'Farmer Community Report (Cloud Firestore)',
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
  };
  if (typeof input.latitude === 'number') payload.latitude = input.latitude;
  if (typeof input.longitude === 'number') payload.longitude = input.longitude;
  if (input.imageUrl) payload.imageUrl = clampStr(input.imageUrl, 180000);

  try {
    await setDoc(doc(db, 'farmer_reports', reportId), payload);
    return {
      id: reportId,
      userId: uid,
      reporterLabel: String(payload.reporterLabel),
      category: input.problemCategory,
      title: String(payload.title),
      description: String(payload.description),
      district: String(payload.district),
      village: String(payload.village),
      crop: String(payload.cropName),
      imageDataUrl: input.imageUrl,
      lat: input.latitude,
      lng: input.longitude,
      date: String(payload.date),
      source: String(payload.source),
      timestamp: new Date().toISOString(),
      isSample: Boolean(input.isSample),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farmer_reports/${reportId}`);
    throw err;
  }
}

export function subscribeFarmerReports(
  onData: (reports: FarmerReportRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'farmer_reports'),
    where('status', 'in', ['open', 'reviewed', 'resolved'])
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FarmerReportRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.reportId || docSnap.id,
          userId: d.userId,
          reporterLabel: d.reporterLabel || 'Community Farmer',
          category: d.problemCategory || 'other',
          title: d.title || `${d.cropName || 'Crop'} Issue`,
          description: d.description || '',
          district: d.district || '',
          village: d.village || '',
          crop: d.cropName || 'General',
          imageDataUrl: d.imageUrl || undefined,
          lat: typeof d.latitude === 'number' ? d.latitude : undefined,
          lng: typeof d.longitude === 'number' ? d.longitude : undefined,
          date: d.date || toIso(d.createdAt).slice(0, 10),
          source: d.source || 'Farmer Community Report',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'farmer_reports');
      onError?.(err);
    }
  );
}

// =========================================================================
// 8. FARMER INTERVIEWS COLLECTION (farmer_interviews/{interviewId})
// =========================================================================

export async function createFarmerInterview(
  uid: string,
  input: {
    farmerNameOrId: string;
    district: string;
    village?: string;
    farmSizeAcres?: number;
    crop: string;
    mainProblem: string;
    answers: FarmerInterviewRecord['answers'];
    date?: string;
    isSample?: boolean;
  }
): Promise<FarmerInterviewRecord> {
  const interviewId = makeDocId('int');
  const payload = {
    interviewId,
    userId: uid,
    farmerNameOrAnonymous: clampStr(input.farmerNameOrId, 120, 'Anonymous Farmer'),
    district: clampStr(input.district, 80, 'Villupuram'),
    village: clampStr(input.village || '', 120),
    farmSize: Number(input.farmSizeAcres || 0),
    crop: clampStr(input.crop, 120, 'Paddy'),
    mainProblem: clampStr(input.mainProblem, 300, 'Farming challenge'),
    responses: {
      dailyChallenges: clampStr(input.answers.dailyChallenges, 1000),
      weatherAndWaterImpact: clampStr(input.answers.weatherAndWaterImpact, 1000),
      marketExperience: clampStr(input.answers.marketExperience, 1000),
      informationSources: clampStr(input.answers.informationSources, 1000),
      hopesAndNeeds: clampStr(input.answers.hopesAndNeeds, 1000),
    },
    interviewDate: clampStr(input.date || new Date().toISOString().slice(0, 10), 32),
    source: input.isSample ? 'Sample Demo Interview Record' : 'Actual Farmer Interview Record',
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'farmer_interviews', interviewId), payload);
    return {
      id: interviewId,
      userId: uid,
      farmerNameOrId: payload.farmerNameOrAnonymous,
      district: payload.district,
      village: payload.village,
      farmSizeAcres: payload.farmSize,
      crop: payload.crop,
      mainProblem: payload.mainProblem,
      answers: payload.responses,
      date: payload.interviewDate,
      source: payload.source,
      timestamp: new Date().toISOString(),
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farmer_interviews/${interviewId}`);
    throw err;
  }
}

export async function deleteFarmerInterview(interviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'farmer_interviews', interviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `farmer_interviews/${interviewId}`);
    throw err;
  }
}

export function subscribeFarmerInterviews(
  uid: string,
  onData: (interviews: FarmerInterviewRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'farmer_interviews'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: FarmerInterviewRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const r = d.responses || {};
        items.push({
          id: d.interviewId || docSnap.id,
          userId: d.userId,
          farmerNameOrId: d.farmerNameOrAnonymous || 'Farmer',
          district: d.district || '',
          village: d.village || '',
          farmSizeAcres: Number(d.farmSize || 0),
          crop: d.crop || '',
          mainProblem: d.mainProblem || '',
          answers: {
            dailyChallenges: r.dailyChallenges || '',
            weatherAndWaterImpact: r.weatherAndWaterImpact || '',
            marketExperience: r.marketExperience || '',
            informationSources: r.informationSources || '',
            hopesAndNeeds: r.hopesAndNeeds || '',
          },
          date: d.interviewDate || toIso(d.createdAt).slice(0, 10),
          source: d.source || 'Actual Farmer Interview Record',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'farmer_interviews')
  );
}

// =========================================================================
// 9. RECOMMENDATIONS COLLECTION (recommendations/{recommendationId})
// =========================================================================

export async function saveRecommendationRecord(
  uid: string,
  input: {
    farmId: string;
    recommendationType: 'crop' | 'irrigation';
    district: string;
    soilType: string;
    farmAreaAcres?: number;
    waterAvailability?: string;
    season?: string;
    preferences?: string;
    title: string;
    description: string;
    supportingData: string;
    dataSources: string[];
    items?: SavedCropRecommendation['recommendations'];
    disclaimer?: string;
    language: Language;
    source?: string;
    isSample?: boolean;
  }
): Promise<SavedCropRecommendation> {
  const recommendationId = makeDocId('rec');
  const payload = {
    recommendationId,
    userId: uid,
    farmId: clampStr(input.farmId || input.district, 128, 'district_default'),
    recommendationType: input.recommendationType,
    district: clampStr(input.district, 80, 'Villupuram'),
    soilType: clampStr(input.soilType, 100, 'Red Loamy Soil'),
    farmAreaAcres: Number(input.farmAreaAcres || 0),
    waterAvailability: clampStr(input.waterAvailability || 'moderate', 60),
    season: clampStr(input.season || 'Samba', 80),
    preferences: clampStr(input.preferences || '', 400),
    title: clampStr(input.title, 200, 'Agronomy Recommendation'),
    description: clampStr(input.description, 2000, 'AI recommendation generated.'),
    supportingData: clampStr(input.supportingData, 2000, 'District weather and soil profile.'),
    dataSources: clampList(input.dataSources, 15, 200),
    items: Array.isArray(input.items) ? input.items.slice(0, 12) : [],
    disclaimer: clampStr(input.disclaimer || '', 600),
    language: input.language === 'ta' ? 'ta' : 'en',
    source: clampStr(input.source || 'Google Gemini AI (Agronomy Recommendation)', 160),
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'recommendations', recommendationId), payload);
    return {
      id: recommendationId,
      userId: uid,
      district: payload.district,
      soilType: payload.soilType,
      farmAreaAcres: payload.farmAreaAcres,
      waterAvailability: payload.waterAvailability,
      season: payload.season,
      preferences: payload.preferences,
      verifiedWeatherContext: payload.supportingData,
      recommendations: payload.items,
      disclaimer: payload.disclaimer,
      language: input.language,
      source: payload.source,
      timestamp: new Date().toISOString(),
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `recommendations/${recommendationId}`);
    throw err;
  }
}

export function subscribeRecommendations(
  uid: string,
  onData: (recs: SavedCropRecommendation[]) => void
): Unsubscribe {
  const q = query(collection(db, 'recommendations'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: SavedCropRecommendation[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.recommendationType !== 'crop') return;
        items.push({
          id: d.recommendationId || docSnap.id,
          userId: d.userId,
          district: d.district || '',
          soilType: d.soilType || '',
          farmAreaAcres: Number(d.farmAreaAcres || 0),
          waterAvailability: d.waterAvailability || 'moderate',
          season: d.season || '',
          preferences: d.preferences || '',
          verifiedWeatherContext: d.supportingData || '',
          recommendations: Array.isArray(d.items) ? d.items : [],
          disclaimer: d.disclaimer || '',
          language: d.language === 'ta' ? 'ta' : 'en',
          source: d.source || 'Google Gemini AI',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'recommendations')
  );
}

// =========================================================================
// 10. FARMING CALENDAR COLLECTION (farming_calendar/{taskId})
// =========================================================================

export async function saveFarmingCalendarTasks(
  uid: string,
  input: {
    farmId: string;
    crop: string;
    district: string;
    sowingDate: string;
    tasks: Array<{
      dayOffset: number;
      dueDate: string;
      stage: CalendarTask['stage'];
      title: string;
      description: string;
      weatherNote?: string;
    }>;
    source?: string;
    isSample?: boolean;
  }
): Promise<string> {
  const calendarGroupId = makeDocId('cal');
  try {
    const batch = writeBatch(db);
    for (const task of input.tasks) {
      const taskId = makeDocId('tsk');
      batch.set(doc(db, 'farming_calendar', taskId), {
        taskId,
        userId: uid,
        farmId: clampStr(input.farmId || input.district, 128, 'district_default'),
        calendarGroupId,
        crop: clampStr(input.crop, 80, 'Paddy'),
        district: clampStr(input.district, 80, 'Villupuram'),
        sowingDate: clampStr(input.sowingDate, 32),
        dayOffset: Number(task.dayOffset || 0),
        stage: task.stage || 'inspection',
        taskName: clampStr(task.title, 200, 'Farm Task'),
        taskDescription: clampStr(task.description, 1000, 'Scheduled farming activity'),
        weatherNote: clampStr(task.weatherNote || '', 400),
        dueDate: clampStr(task.dueDate, 32),
        status: 'pending',
        source: clampStr(input.source || 'Google Gemini AI + Live Weather Context', 160),
        isSample: Boolean(input.isSample),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return calendarGroupId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'farming_calendar');
    throw err;
  }
}

export async function addSingleCalendarTask(
  uid: string,
  input: {
    calendarGroupId: string;
    farmId: string;
    crop: string;
    district: string;
    sowingDate: string;
    title: string;
    description: string;
    dueDate: string;
    stage: CalendarTask['stage'];
  }
): Promise<void> {
  const taskId = makeDocId('tsk');
  const offset = Math.round(
    (new Date(input.dueDate).getTime() - new Date(input.sowingDate).getTime()) / 86400000
  );
  try {
    await setDoc(doc(db, 'farming_calendar', taskId), {
      taskId,
      userId: uid,
      farmId: clampStr(input.farmId || input.district, 128, 'district_default'),
      calendarGroupId: clampStr(input.calendarGroupId, 128),
      crop: clampStr(input.crop, 80, 'Paddy'),
      district: clampStr(input.district, 80, 'Villupuram'),
      sowingDate: clampStr(input.sowingDate, 32),
      dayOffset: Number.isNaN(offset) ? 0 : offset,
      stage: input.stage || 'inspection',
      taskName: clampStr(input.title, 200, 'Custom Reminder'),
      taskDescription: clampStr(input.description || 'Custom farmer reminder', 1000),
      weatherNote: '',
      dueDate: clampStr(input.dueDate, 32),
      status: 'pending',
      source: 'Farmer Custom Task',
      isSample: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farming_calendar/${taskId}`);
    throw err;
  }
}

export async function toggleCalendarTaskStatus(taskId: string, completed: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'farming_calendar', taskId), {
      status: completed ? 'completed' : 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `farming_calendar/${taskId}`);
    throw err;
  }
}

export function subscribeFarmingCalendars(
  uid: string,
  onData: (calendars: FarmingCalendarRecord[], rawTaskCount: number) => void
): Unsubscribe {
  const q = query(collection(db, 'farming_calendar'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const groupMap = new Map<string, FarmingCalendarRecord>();
      let count = 0;
      snap.forEach((docSnap) => {
        count += 1;
        const d = docSnap.data();
        const groupId = d.calendarGroupId || `${d.crop}_${d.sowingDate}`;
        if (!groupMap.has(groupId)) {
          groupMap.set(groupId, {
            id: groupId,
            userId: d.userId,
            crop: d.crop || 'Paddy',
            district: d.district || 'Villupuram',
            sowingDate: d.sowingDate || d.dueDate || '',
            tasks: [],
            source: d.source || 'Cloud Firestore Farming Calendar',
            timestamp: toIso(d.createdAt),
            isSample: Boolean(d.isSample),
          });
        }
        groupMap.get(groupId)!.tasks.push({
          id: d.taskId || docSnap.id,
          dayOffset: Number(d.dayOffset || 0),
          dueDate: d.dueDate || '',
          stage: d.stage || 'inspection',
          title: d.taskName || 'Task',
          description: d.taskDescription || '',
          weatherNote: d.weatherNote || undefined,
          completed: d.status === 'completed',
        });
      });

      const calendars = Array.from(groupMap.values()).map((cal) => ({
        ...cal,
        tasks: cal.tasks.sort((a, b) => a.dayOffset - b.dayOffset),
      }));
      onData(sortByTimestampDesc(calendars), count);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'farming_calendar')
  );
}

// =========================================================================
// 11. EMPATHY MAPS COLLECTION (empathy_maps/{empathyMapId})
// =========================================================================

export async function saveEmpathyMapRecord(
  uid: string,
  input: {
    title: string;
    interviewCount: number;
    interviewIds: string[];
    targetUsersSummary: string;
    thinks: EmpathyMapRecord['thinks'];
    feels: EmpathyMapRecord['feels'];
    says: EmpathyMapRecord['says'];
    does: EmpathyMapRecord['does'];
    summaryNote: string;
    language: Language;
    source?: string;
    isSample?: boolean;
  }
): Promise<EmpathyMapRecord> {
  const empathyMapId = makeDocId('emp');
  const generatedAt = new Date().toISOString();
  const payload = {
    empathyMapId,
    userId: uid,
    researchId: clampStr(`res_${uid.slice(0, 12)}`, 128),
    title: clampStr(input.title, 200, 'Tamil Nadu Farmer Empathy Map'),
    interviewCount: Number(input.interviewCount || 0),
    targetUsersSummary: clampStr(input.targetUsersSummary, 1000, ''),
    thinks: input.thinks.slice(0, 20),
    feels: input.feels.slice(0, 20),
    says: input.says.slice(0, 20),
    does: input.does.slice(0, 20),
    evidence: clampList(input.interviewIds, 50, 128),
    summaryNote: clampStr(input.summaryNote, 1000, ''),
    language: input.language === 'ta' ? 'ta' : 'en',
    source: clampStr(input.source || 'Gemini AI Empathy Synthesis', 160),
    isSample: Boolean(input.isSample),
    generatedAt,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'empathy_maps', empathyMapId), payload);
    return {
      id: empathyMapId,
      userId: uid,
      title: payload.title,
      interviewCount: payload.interviewCount,
      interviewIds: payload.evidence,
      targetUsersSummary: payload.targetUsersSummary,
      thinks: payload.thinks,
      feels: payload.feels,
      says: payload.says,
      does: payload.does,
      summaryNote: payload.summaryNote,
      language: input.language,
      source: payload.source,
      timestamp: generatedAt,
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `empathy_maps/${empathyMapId}`);
    throw err;
  }
}

export function subscribeEmpathyMaps(
  uid: string,
  onData: (maps: EmpathyMapRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'empathy_maps'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: EmpathyMapRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.empathyMapId || docSnap.id,
          userId: d.userId,
          title: d.title || 'Tamil Nadu Farmer Empathy Map',
          interviewCount: Number(d.interviewCount || 0),
          interviewIds: Array.isArray(d.evidence) ? d.evidence : [],
          targetUsersSummary: d.targetUsersSummary || '',
          thinks: Array.isArray(d.thinks) ? d.thinks : [],
          feels: Array.isArray(d.feels) ? d.feels : [],
          says: Array.isArray(d.says) ? d.says : [],
          does: Array.isArray(d.does) ? d.does : [],
          summaryNote: d.summaryNote || '',
          language: d.language === 'ta' ? 'ta' : 'en',
          source: d.source || 'Gemini AI Empathy Synthesis',
          timestamp: d.generatedAt || toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'empathy_maps')
  );
}

// =========================================================================
// 12. IDENTIFIED PROBLEMS COLLECTION (identified_problems/{problemId})
// =========================================================================

export async function saveIdentifiedProblemsBatch(
  uid: string,
  problems: Array<Omit<IdentifiedProblemRecord, 'id' | 'timestamp'>>
): Promise<IdentifiedProblemRecord[]> {
  const saved: IdentifiedProblemRecord[] = [];
  const researchId = `res_${Date.now().toString(36)}`;
  try {
    const batch = writeBatch(db);
    for (const p of problems) {
      const problemId = makeDocId('prb');
      const severity = Math.min(10, Math.max(1, Math.round(Number(p.severityScore || 5))));
      const payload = {
        problemId,
        userId: uid,
        researchId,
        problemTitle: clampStr(p.title, 240, 'Identified Farming Problem'),
        category: clampStr(p.category, 80, 'Agronomy'),
        problemDescription: clampStr(p.evidenceSummary, 1500, 'Identified from farmer evidence.'),
        affectedUsers: Math.max(0, Math.round(Number(p.usersAffected || 1))),
        severity,
        urgency: Math.min(10, Math.max(1, Math.round(Number(p.urgencyScore || 5)))),
        feasibility: Math.min(10, Math.max(1, Math.round(Number(p.feasibilityScore || 5)))),
        priorityScore: Number(p.priorityScore || 50),
        frequency: Math.max(0, Math.round(Number(p.frequencyCount || 1))),
        affectedRegions: clampList(p.affectedRegions, 40, 80),
        affectedCrops: clampList(p.affectedCrops, 30, 80),
        possibleRootCauses: clampList(p.possibleRootCauses, 15, 240),
        supportingEvidence: clampStr(p.evidenceSummary, 1500, 'Evidence from recorded interviews and reports.'),
        source: clampStr(p.source || 'Evidence Analysis', 160),
        isSample: Boolean(p.isSample),
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'identified_problems', problemId), payload);
      saved.push({
        id: problemId,
        title: payload.problemTitle,
        category: payload.category,
        frequencyCount: payload.frequency,
        usersAffected: payload.affectedUsers,
        severityScore: payload.severity,
        urgencyScore: payload.urgency,
        feasibilityScore: payload.feasibility,
        priorityScore: payload.priorityScore,
        affectedRegions: payload.affectedRegions,
        affectedCrops: payload.affectedCrops,
        possibleRootCauses: payload.possibleRootCauses,
        evidenceSummary: payload.supportingEvidence,
        source: payload.source,
        timestamp: new Date().toISOString(),
        isSample: payload.isSample,
      });
    }
    await batch.commit();
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'identified_problems');
    throw err;
  }
}

export function subscribeIdentifiedProblems(
  uid: string,
  onData: (problems: IdentifiedProblemRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'identified_problems'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: IdentifiedProblemRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.problemId || docSnap.id,
          title: d.problemTitle || '',
          category: d.category || 'General',
          frequencyCount: Number(d.frequency || 0),
          usersAffected: Number(d.affectedUsers || 0),
          severityScore: Number(d.severity || 5),
          urgencyScore: Number(d.urgency || 5),
          feasibilityScore: Number(d.feasibility || 5),
          priorityScore: Number(d.priorityScore || 0),
          affectedRegions: Array.isArray(d.affectedRegions) ? d.affectedRegions : [],
          affectedCrops: Array.isArray(d.affectedCrops) ? d.affectedCrops : [],
          possibleRootCauses: Array.isArray(d.possibleRootCauses) ? d.possibleRootCauses : [],
          evidenceSummary: d.supportingEvidence || d.problemDescription || '',
          source: d.source || 'Evidence Analysis',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      items.sort((a, b) => b.priorityScore - a.priorityScore);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'identified_problems')
  );
}

// =========================================================================
// 13. SOLUTIONS COLLECTION (solutions/{solutionId})
// =========================================================================

export async function saveSolutionRecord(
  uid: string,
  input: {
    problemId: string;
    problemTitle: string;
    problemStatement: string;
    rootCause: string;
    targetUsers: string;
    tiers: SolutionRecord['tiers'];
    language: Language;
    source?: string;
    isSample?: boolean;
  }
): Promise<SolutionRecord> {
  const solutionId = makeDocId('sol');
  const leadTier = input.tiers[0];
  const payload = {
    solutionId,
    userId: uid,
    problemId: clampStr(input.problemId || 'custom', 128, 'custom'),
    problemTitle: clampStr(input.problemTitle, 240, 'Farming Problem'),
    solutionTitle: clampStr(leadTier?.title || input.problemTitle, 240, '3-Tier Solution Blueprint'),
    problemStatement: clampStr(input.problemStatement, 1200, ''),
    rootCause: clampStr(input.rootCause, 1000, ''),
    targetUsers: clampStr(input.targetUsers, 500, ''),
    description: clampStr(leadTier?.proposedSolution || input.problemStatement, 2000, '3-tier farming solution.'),
    implementation: clampStr(leadTier?.technicalImplementation || 'Mobile-first Tamil Nadu deployment.', 2000),
    expectedBenefits: clampStr(leadTier?.expectedBenefit || 'Improved timeliness and resilience.', 1500),
    limitations: clampStr(leadTier?.limitations || 'Requires connectivity and local officer coordination.', 1500),
    tiers: input.tiers.slice(0, 5),
    language: input.language === 'ta' ? 'ta' : 'en',
    source: clampStr(input.source || 'Google Gemini AI (3-Tier Solution Blueprint)', 160),
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'solutions', solutionId), payload);
    return {
      id: solutionId,
      userId: uid,
      problemId: payload.problemId,
      problemTitle: payload.problemTitle,
      problemStatement: payload.problemStatement,
      rootCause: payload.rootCause,
      targetUsers: payload.targetUsers,
      tiers: payload.tiers,
      language: input.language,
      source: payload.source,
      timestamp: new Date().toISOString(),
      isSample: payload.isSample,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `solutions/${solutionId}`);
    throw err;
  }
}

export function subscribeSolutions(
  uid: string,
  onData: (solutions: SolutionRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'solutions'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: SolutionRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: d.solutionId || docSnap.id,
          userId: d.userId,
          problemId: d.problemId || 'custom',
          problemTitle: d.problemTitle || d.solutionTitle || '',
          problemStatement: d.problemStatement || d.description || '',
          rootCause: d.rootCause || '',
          targetUsers: d.targetUsers || '',
          tiers: Array.isArray(d.tiers) ? d.tiers : [],
          language: d.language === 'ta' ? 'ta' : 'en',
          source: d.source || 'Google Gemini AI',
          timestamp: toIso(d.createdAt),
          isSample: Boolean(d.isSample),
        });
      });
      onData(sortByTimestampDesc(items));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'solutions')
  );
}

// =========================================================================
// DEMO SEEDING & CLEANUP IN CLOUD FIRESTORE (Explicitly tagged isSample: true)
// =========================================================================

export async function seedDemoRecordsToFirestore(uid: string): Promise<{ added: number }> {
  let added = 0;

  await createFarmRecord(uid, {
    farmName: '[Sample] Villupuram Paddy & Groundnut Plot',
    district: 'Villupuram',
    taluk: 'Tindivanam',
    village: 'Olakkur',
    latitude: 12.2267,
    longitude: 79.6542,
    boundary: [
      { lat: 12.2274, lng: 79.6534 },
      { lat: 12.2274, lng: 79.655 },
      { lat: 12.2261, lng: 79.655 },
      { lat: 12.2261, lng: 79.6534 },
    ],
    farmArea: 2.4,
    areaUnit: 'acres',
    areaSqMeters: 9712,
    areaHectares: 0.97,
    soilType: 'Red Loamy Soil',
    waterSource: 'Borewell + Seasonal Tank',
    irrigationType: 'Drip & Flood Basin',
    waterAvailability: 'moderate',
    previousCrop: 'Groundnut',
    currentCrop: 'Paddy (ADT 43)',
    notes: 'Sample demo farm plot seeded for hackathon walkthrough.',
    source: 'Sample Demo Data (Labeled)',
    isSample: true,
  });
  added += 1;

  await createFarmerInterview(uid, {
    farmerNameOrId: 'Sample Farmer #1 (Thanjavur Delta)',
    district: 'Thanjavur',
    village: 'Orathanadu',
    farmSizeAcres: 3.5,
    crop: 'Paddy (Samba)',
    mainProblem: 'Unexpected late-monsoon rain damages harvested paddy drying on field bunds',
    answers: {
      dailyChallenges: 'Checking canal water timing and arranging labor before sudden showers.',
      weatherAndWaterImpact: 'Last season 40mm unannounced rain soaked drying sheaves and lowered grain grade.',
      marketExperience: 'Had to travel 18 km to Regulated Market only to find modal price dropped Rs 140/quintal.',
      informationSources: 'Neighbors, local fertilizer shop, and occasional TV weather bulletin.',
      hopesAndNeeds: 'Clear 24-hour Tamil rain alert for my exact village and daily Uzhavar market rates.',
    },
    isSample: true,
  });
  added += 1;

  await createFarmerInterview(uid, {
    farmerNameOrId: 'Sample Farmer #2 (Madurai Dryland)',
    district: 'Madurai',
    village: 'Melur',
    farmSizeAcres: 2.0,
    crop: 'Groundnut & Cotton',
    mainProblem: 'Delayed pest identification and borewell power timing waste irrigation water',
    answers: {
      dailyChallenges: 'Leaf spots spread across half an acre before I could visit the block agri office.',
      weatherAndWaterImpact: 'Irrigated the morning before a heavy evening shower because forecast was unclear.',
      marketExperience: 'Middlemen quote lower rates when farmers lack official Madurai market reference prices.',
      informationSources: 'Fellow farmers on WhatsApp and agri input dealer.',
      hopesAndNeeds: 'Phone photo check for leaf spots in Tamil and advice on whether to skip irrigation.',
    },
    isSample: true,
  });
  added += 1;

  await createFarmerReport(uid, {
    reporterLabel: 'Sample Demo Farmer (Villupuram)',
    title: 'Sample: Leaf blight spotting after humid week in Samba paddy',
    district: 'Villupuram',
    village: 'Olakkur',
    latitude: 12.2267,
    longitude: 79.6542,
    cropName: 'Paddy',
    problemCategory: 'crop_disease',
    description: 'Yellow-brown tip discoloration observed across 2 acres following 3 humid nights.',
    isSample: true,
  });
  added += 1;

  await createFarmerReport(uid, {
    reporterLabel: 'Sample Demo Farmer (Coimbatore)',
    title: 'Sample: Sudden evening wind & rain lodged banana stems',
    district: 'Coimbatore',
    village: 'Pollachi',
    latitude: 10.6581,
    longitude: 77.0087,
    cropName: 'Banana',
    problemCategory: 'rain_damage',
    description: 'Gusty showers damaged mature banana plants; earlier hyperlocal wind/rain alert would help propping.',
    isSample: true,
  });
  added += 1;

  await createMarketPriceRecord(uid, {
    cropName: 'Paddy',
    variety: 'ADT-43 / Common',
    marketName: 'Villupuram Regulated Market',
    district: 'Villupuram',
    minimumPrice: 2080,
    maximumPrice: 2340,
    modalPrice: 2210,
    unit: 'INR / Quintal',
    source: 'Sample Demo Entry (Clearly Labeled — Not Live Agmarknet)',
    sourceUrl: 'https://www.tnagmark.tn.gov.in/',
    verificationStatus: 'sample_demo',
    isSample: true,
  });
  added += 1;

  await createMarketPriceRecord(uid, {
    cropName: 'Tomato',
    variety: 'Naatu / Local',
    marketName: 'Madurai Mattuthavani Uzhavar Sandhai',
    district: 'Madurai',
    minimumPrice: 1800,
    maximumPrice: 2600,
    modalPrice: 2200,
    unit: 'INR / Quintal',
    source: 'Sample Demo Entry (Clearly Labeled — Not Live Agmarknet)',
    sourceUrl: 'https://www.tnagmark.tn.gov.in/',
    verificationStatus: 'sample_demo',
    isSample: true,
  });
  added += 1;

  return { added };
}

export async function clearDemoRecordsFromFirestore(uid: string): Promise<{ removed: number }> {
  const targetCollections = [
    'farms',
    'farmer_interviews',
    'farmer_reports',
    'market_prices',
    'crop_analyses',
    'recommendations',
    'farming_calendar',
    'empathy_maps',
    'identified_problems',
    'solutions',
  ];

  let removed = 0;
  for (const colName of targetCollections) {
    try {
      const snap = await getDocs(
        query(collection(db, colName), where('userId', '==', uid), where('isSample', '==', true))
      );
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
        removed += 1;
      }
    } catch {
      // fallback without composite index: filter in memory by userId
      try {
        const snap = await getDocs(query(collection(db, colName), where('userId', '==', uid)));
        for (const d of snap.docs) {
          if (d.data().isSample === true) {
            await deleteDoc(d.ref);
            removed += 1;
          }
        }
      } catch {
        // ignore single collection errors during cleanup
      }
    }
  }
  return { removed };
}

// =========================================================================
// LIVE FIRESTORE DIAGNOSTIC TEST (Write + Read + Real-Time Listener + Delete)
// =========================================================================

export async function runFirestoreRoundTripDiagnostic(uid: string): Promise<{
  writeOk: boolean;
  readOk: boolean;
  listenerOk: boolean;
  deleteOk: boolean;
  latencyMs: number;
  error?: string;
}> {
  const started = performance.now();
  const recordId = makeDocId('diag');
  const ref = doc(db, 'weather_records', recordId);

  let writeOk = false;
  let readOk = false;
  let listenerOk = false;
  let deleteOk = false;

  try {
    // 1. Set up real-time onSnapshot listener on the diagnostic document
    const listenerPromise = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        unsub();
        resolve(false);
      }, 5000);
      const unsub = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists() && snap.data()?.recordId === recordId) {
            clearTimeout(timer);
            unsub();
            resolve(true);
          }
        },
        () => {
          clearTimeout(timer);
          unsub();
          resolve(false);
        }
      );
    });

    // 2. Write strictly schema-valid diagnostic document
    await setDoc(ref, {
      recordId,
      userId: uid,
      farmId: 'diagnostic_probe',
      district: 'Villupuram',
      location: 'Diagnostic Probe',
      latitude: 11.9401,
      longitude: 79.4861,
      temperature: 30,
      humidity: 60,
      rainfall: 0,
      rainProbability: 10,
      windSpeed: 8,
      weatherCondition: 'Diagnostic Check',
      forecastDate: new Date().toISOString().slice(0, 10),
      source: 'AgriPulse Firestore Diagnostic',
      fetchedAt: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
    writeOk = true;

    // 3. Read back document
    const snap = await getDoc(ref);
    readOk = snap.exists() && snap.data()?.recordId === recordId;

    // 4. Confirm real-time listener fired
    listenerOk = await listenerPromise;

    // 5. Clean up diagnostic document
    await deleteDoc(ref);
    deleteOk = true;

    return {
      writeOk,
      readOk,
      listenerOk,
      deleteOk,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    return {
      writeOk,
      readOk,
      listenerOk,
      deleteOk,
      latencyMs: Math.round(performance.now() - started),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
