import {
  addDoc,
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
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AgriProductRecord,
  CalendarTask,
  EmpathyMapRecord,
  EquipmentRentalRecord,
  FarmerInterviewRecord,
  FarmerReportRecord,
  FarmerUser,
  FarmingCalendarRecord,
  FarmLocationRecord,
  IdentifiedProblemRecord,
  LandSoilProfile,
  Language,
  MarketplaceEnquiryRecord,
  MarketPriceRecord,
  PhotoAnalysisResult,
  SavedCropRecommendation,
  SeedListingRecord,
  SolutionRecord,
  WeatherAlertItem,
} from '../types';

function clip(val: string | undefined | null, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clipList(arr: string[] | undefined, maxItems: number, maxStr = 550): string[] {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, maxItems).map((s) => clip(s, maxStr)).filter(Boolean);
}

function toIso(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string' && ts) return ts;
  return new Date().toISOString();
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to save records to Firebase Firestore.');
  }
  return uid;
}

/**
 * Compresses any uploaded image data URL into a compact JPEG thumbnail (< 150 KB)
 * so Firestore documents stay well within the 1MB limit and the 180,000-char rule bound.
 */
export async function compressImageForFirestore(dataUrl: string, maxChars = 150000): Promise<string> {
  if (!dataUrl || dataUrl.length <= maxChars) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, maxChars));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.72;
      let out = canvas.toDataURL('image/jpeg', quality);
      while (out.length > maxChars && quality > 0.2) {
        quality -= 0.15;
        out = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(out.length <= maxChars ? out : out.slice(0, maxChars));
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

// ---------------- USER PROFILE ----------------
export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  preferredLanguage: Language
): Promise<FarmerUser> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        id: uid,
        name: String(d.name || displayName || 'Farmer'),
        email: String(d.email || email),
        role: d.role || 'small_farmer',
        district: String(d.district || 'Villupuram'),
        taluk: String(d.taluk || ''),
        village: String(d.village || ''),
        preferredLanguage: d.preferredLanguage === 'ta' ? 'ta' : 'en',
        createdAt: toIso(d.createdAt),
      };
    }

    const payload = {
      userId: uid,
      name: clip(displayName || email.split('@')[0] || 'Farmer', 120) || 'Farmer',
      email: clip(email, 200),
      role: 'small_farmer' as const,
      district: 'Villupuram',
      taluk: '',
      village: '',
      preferredLanguage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: uid,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      district: payload.district,
      taluk: '',
      village: '',
      preferredLanguage,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(updates: {
  name: string;
  role: FarmerUser['role'];
  district: string;
  taluk: string;
  village: string;
  preferredLanguage: Language;
}): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: clip(updates.name, 120) || 'Farmer',
      role: updates.role,
      district: clip(updates.district, 60) || 'Villupuram',
      taluk: clip(updates.taluk, 80),
      village: clip(updates.village, 80),
      preferredLanguage: updates.preferredLanguage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- PRIVATE FARM LOCATIONS ----------------
export async function saveFarmLocation(input: {
  name: string;
  district: string;
  taluk: string;
  village: string;
  lat: number;
  lng: number;
  boundary: Array<{ lat: number; lng: number }>;
  areaSqMeters: number;
  areaAcres: number;
  areaHectares: number;
  isSample?: boolean;
}): Promise<FarmLocationRecord> {
  const uid = requireUid();
  const path = 'farm_locations';
  const payload = {
    userId: uid,
    name: clip(input.name, 140) || 'My Farm Plot',
    district: clip(input.district, 60) || 'Villupuram',
    taluk: clip(input.taluk, 80),
    village: clip(input.village, 80),
    lat: Number(input.lat),
    lng: Number(input.lng),
    boundary: (input.boundary || []).slice(0, 60).map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) })),
    areaSqMeters: Math.max(0, Number(input.areaSqMeters || 0)),
    areaAcres: Math.max(0, Number(input.areaAcres || 0)),
    areaHectares: Math.max(0, Number(input.areaHectares || 0)),
    source: input.isSample ? 'Sample Demo Data (Map Boundary)' : 'Farmer Map Pin / Approximate Boundary',
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return {
      ...payload,
      id: ref.id,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFarmLocation(id: string): Promise<void> {
  requireUid();
  const path = `farm_locations/${id}`;
  try {
    await deleteDoc(doc(db, 'farm_locations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- WEATHER ALERTS LOG ----------------
export async function logWeatherAlert(alert: WeatherAlertItem): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = 'weather_alerts';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      location: clip(alert.location, 140),
      district: clip(alert.district, 60),
      category: alert.category,
      severity: alert.severity,
      titleEn: clip(alert.titleEn, 160),
      titleTa: clip(alert.titleTa, 200),
      messageEn: clip(alert.messageEn, 600),
      messageTa: clip(alert.messageTa, 800),
      metricSummary: clip(alert.metricSummary, 200),
      source: clip(alert.source, 120),
      sourceUrl: clip(alert.sourceUrl, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- MARKET PRICES ----------------
export async function saveMarketPrice(input: {
  crop: string;
  variety: string;
  district: string;
  market: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit?: string;
  date: string;
  isSample?: boolean;
}): Promise<void> {
  const uid = requireUid();
  const path = 'market_prices';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      isPublic: true,
      crop: clip(input.crop, 80),
      variety: clip(input.variety || 'Standard', 80),
      district: clip(input.district, 60),
      market: clip(input.market, 120),
      minPrice: Math.max(0, Number(input.minPrice || input.modalPrice)),
      maxPrice: Math.max(0, Number(input.maxPrice || input.modalPrice)),
      modalPrice: Math.max(0, Number(input.modalPrice)),
      unit: clip(input.unit || 'INR / Quintal', 40),
      date: clip(input.date || new Date().toISOString().slice(0, 10), 20),
      source: input.isSample ? 'Sample Demo Data (Not Live Feed)' : 'Farmer-Submitted Local Market Entry',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
      verificationStatus: input.isSample ? 'sample_demo' : 'farmer_submitted',
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- SOIL & LAND INFORMATION ----------------
export async function saveSoilProfile(input: {
  district: string;
  taluk: string;
  village: string;
  farmLocationName: string;
  surveyNumber?: string;
  landAreaAcres: number;
  soilType: string;
  irrigationType: string;
  waterAvailability: LandSoilProfile['waterAvailability'];
  previousCrop: string;
  currentCrop: string;
  notes?: string;
  isSample?: boolean;
}): Promise<void> {
  const uid = requireUid();
  const path = 'soil_information';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      district: clip(input.district, 60),
      taluk: clip(input.taluk, 80),
      village: clip(input.village, 80),
      farmLocationName: clip(input.farmLocationName, 140) || 'My Farm',
      surveyNumber: clip(input.surveyNumber, 60),
      landAreaAcres: Math.max(0, Number(input.landAreaAcres || 0)),
      soilType: clip(input.soilType, 80),
      irrigationType: clip(input.irrigationType, 80),
      waterAvailability: input.waterAvailability,
      previousCrop: clip(input.previousCrop, 80),
      currentCrop: clip(input.currentCrop, 80),
      notes: clip(input.notes, 1000),
      source: input.isSample ? 'Sample Demo Data' : 'Farmer-Entered Land & Soil Profile',
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- IMAGE ANALYSES ----------------
export async function savePhotoAnalysis(
  record: Omit<PhotoAnalysisResult, 'id' | 'userId' | 'timestamp'>
): Promise<PhotoAnalysisResult> {
  const uid = requireUid();
  const path = 'image_analyses';
  const compactImg = await compressImageForFirestore(record.imageDataUrl, 150000);
  const payload = {
    userId: uid,
    category: record.category,
    district: clip(record.district, 60),
    language: record.language,
    imageDataUrl: compactImg || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    fileName: clip(record.fileName || 'photo.jpg', 140),
    observations: clipList(record.observations, 20),
    possibleCrop: clip(record.possibleCrop || 'Unidentified', 160),
    visibleSymptoms: clipList(record.visibleSymptoms, 20),
    possibleDiseaseOrPest: clip(record.possibleDiseaseOrPest || 'Requires visual review', 200),
    confidenceLevel: clip(record.confidenceLevel || 'Moderate', 80),
    possibleCauses: clipList(record.possibleCauses, 20),
    recommendedNextSteps: clipList(record.recommendedNextSteps, 20),
    preventionSuggestions: clipList(record.preventionSuggestions, 20),
    expertConfirmationRecommended: Boolean(record.expertConfirmationRecommended),
    expertConfirmationReason: clip(record.expertConfirmationReason || 'Consult local officer if symptoms worsen.', 600),
    soilLabTestingNotice: clip(record.soilLabTestingNotice || '', 600),
    disclaimer: clip(record.disclaimer || 'AI triage only; not a laboratory diagnosis.', 600),
    source: clip(record.source || 'Google Gemini Vision (gemini-4-hydrogen)', 120),
    isSample: Boolean(record.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return {
      ...payload,
      id: ref.id,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- SAVED CROP RECOMMENDATIONS ----------------
export async function saveCropRecommendation(
  record: Omit<SavedCropRecommendation, 'id' | 'userId' | 'timestamp'>
): Promise<SavedCropRecommendation> {
  const uid = requireUid();
  const path = 'saved_recommendations';
  const payload = {
    userId: uid,
    district: clip(record.district, 60),
    soilType: clip(record.soilType, 80),
    farmAreaAcres: Math.max(0, Number(record.farmAreaAcres || 0)),
    waterAvailability: clip(record.waterAvailability, 40),
    season: clip(record.season, 80),
    preferences: clip(record.preferences, 300),
    verifiedWeatherContext: clip(record.verifiedWeatherContext, 400),
    recommendations: (record.recommendations || []).slice(0, 10),
    disclaimer: clip(record.disclaimer || 'AI recommendation; no yield guarantee.', 600),
    language: record.language,
    source: clip(record.source || 'Google Gemini AI (Agronomy Recommendation)', 140),
    isSample: Boolean(record.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { ...payload, id: ref.id, timestamp: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- FARMING CALENDARS ----------------
export async function saveFarmingCalendar(input: {
  crop: string;
  district: string;
  sowingDate: string;
  tasks: CalendarTask[];
  source?: string;
}): Promise<FarmingCalendarRecord> {
  const uid = requireUid();
  const path = 'farming_calendars';
  const payload = {
    userId: uid,
    crop: clip(input.crop, 80),
    district: clip(input.district, 60),
    sowingDate: clip(input.sowingDate, 20),
    tasks: (input.tasks || []).slice(0, 50),
    source: clip(input.source || 'Google Gemini AI + Live Weather Context', 140),
    isSample: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { ...payload, id: ref.id, timestamp: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCalendarTasks(calendarId: string, tasks: CalendarTask[]): Promise<void> {
  requireUid();
  const path = `farming_calendars/${calendarId}`;
  try {
    await updateDoc(doc(db, 'farming_calendars', calendarId), {
      tasks: tasks.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- FARMER COMMUNITY REPORTS ----------------
export async function saveFarmerReport(input: {
  reporterLabel: string;
  category: FarmerReportRecord['category'];
  title: string;
  description: string;
  district: string;
  village: string;
  crop: string;
  imageDataUrl?: string;
  date?: string;
  isSample?: boolean;
}): Promise<void> {
  const uid = requireUid();
  const path = 'farmer_reports';
  const compactImg = input.imageDataUrl
    ? await compressImageForFirestore(input.imageDataUrl, 150000)
    : '';
  const payload: Record<string, unknown> = {
    userId: uid,
    isPublic: true,
    reporterLabel: clip(input.reporterLabel || 'Community Farmer', 80),
    category: input.category,
    title: clip(input.title, 180),
    description: clip(input.description, 2000),
    district: clip(input.district, 60),
    village: clip(input.village, 80),
    crop: clip(input.crop || 'General', 80),
    date: clip(input.date || new Date().toISOString().slice(0, 10), 20),
    source: input.isSample ? 'Sample Demo Data' : 'Farmer Community Report',
    isSample: Boolean(input.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (compactImg) payload.imageDataUrl = compactImg;

  try {
    await addDoc(collection(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- FARMER INTERVIEWS & EMPATHY MAPS ----------------
export async function saveFarmerInterview(
  input: {
    farmerNameOrId: string;
    district: string;
    village: string;
    farmSizeAcres: number;
    crop: string;
    mainProblem: string;
    answers: FarmerInterviewRecord['answers'];
    date?: string;
    isSample?: boolean;
  },
  editingId?: string | null
): Promise<void> {
  const uid = requireUid();
  const safeAnswers = {
    dailyChallenges: clip(input.answers.dailyChallenges, 1000),
    weatherAndWaterImpact: clip(input.answers.weatherAndWaterImpact, 1000),
    marketExperience: clip(input.answers.marketExperience, 1000),
    informationSources: clip(input.answers.informationSources, 1000),
    hopesAndNeeds: clip(input.answers.hopesAndNeeds, 1000),
  };

  if (editingId) {
    const path = `farmer_interviews/${editingId}`;
    try {
      await updateDoc(doc(db, 'farmer_interviews', editingId), {
        farmerNameOrId: clip(input.farmerNameOrId, 100),
        district: clip(input.district, 60),
        village: clip(input.village, 80),
        farmSizeAcres: Math.max(0, Number(input.farmSizeAcres || 0)),
        crop: clip(input.crop, 80),
        mainProblem: clip(input.mainProblem, 300),
        answers: safeAnswers,
        date: clip(input.date || new Date().toISOString().slice(0, 10), 20),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const path = 'farmer_interviews';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      isPublic: true,
      farmerNameOrId: clip(input.farmerNameOrId, 100),
      district: clip(input.district, 60),
      village: clip(input.village, 80),
      farmSizeAcres: Math.max(0, Number(input.farmSizeAcres || 0)),
      crop: clip(input.crop, 80),
      mainProblem: clip(input.mainProblem, 300),
      answers: safeAnswers,
      date: clip(input.date || new Date().toISOString().slice(0, 10), 20),
      source: input.isSample ? 'Sample Demo Data' : 'Actual Farmer Interview Record',
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFarmerInterview(id: string): Promise<void> {
  requireUid();
  const path = `farmer_interviews/${id}`;
  try {
    await deleteDoc(doc(db, 'farmer_interviews', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveEmpathyMap(
  map: Omit<EmpathyMapRecord, 'id' | 'userId' | 'timestamp'>
): Promise<EmpathyMapRecord> {
  const uid = requireUid();
  const path = 'empathy_maps';
  const payload = {
    userId: uid,
    isPublic: true,
    title: clip(map.title, 180),
    interviewCount: Math.max(1, Number(map.interviewCount || 1)),
    interviewIds: clipList(map.interviewIds, 50, 128),
    targetUsersSummary: clip(map.targetUsersSummary, 1000),
    thinks: (map.thinks || []).slice(0, 20),
    feels: (map.feels || []).slice(0, 20),
    says: (map.says || []).slice(0, 20),
    does: (map.does || []).slice(0, 20),
    summaryNote: clip(map.summaryNote, 1000),
    language: map.language,
    source: clip(map.source, 160),
    isSample: Boolean(map.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { ...payload, id: ref.id, timestamp: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- IDENTIFIED PROBLEMS & 3-TIER SOLUTIONS ----------------
export async function saveIdentifiedProblems(
  problems: Array<Omit<IdentifiedProblemRecord, 'id' | 'timestamp'>>
): Promise<void> {
  const uid = requireUid();
  const path = 'identified_problems';
  try {
    for (const p of problems.slice(0, 10)) {
      await addDoc(collection(db, path), {
        userId: uid,
        isPublic: true,
        title: clip(p.title, 200),
        category: clip(p.category, 80),
        frequencyCount: Math.max(0, Number(p.frequencyCount || 0)),
        usersAffected: Math.max(0, Number(p.usersAffected || 0)),
        severityScore: Math.min(10, Math.max(1, Number(p.severityScore || 5))),
        urgencyScore: Math.min(10, Math.max(1, Number(p.urgencyScore || 5))),
        feasibilityScore: Math.min(10, Math.max(1, Number(p.feasibilityScore || 5))),
        priorityScore: Math.min(100, Math.max(0, Number(p.priorityScore || 50))),
        affectedRegions: clipList(p.affectedRegions, 40, 80),
        affectedCrops: clipList(p.affectedCrops, 30, 80),
        possibleRootCauses: clipList(p.possibleRootCauses, 20, 300),
        evidenceSummary: clip(p.evidenceSummary, 1500),
        source: clip(p.source, 160),
        isSample: Boolean(p.isSample),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveSolutionBlueprint(
  sol: Omit<SolutionRecord, 'id' | 'userId' | 'timestamp'>
): Promise<SolutionRecord> {
  const uid = requireUid();
  const path = 'solutions';
  const payload = {
    userId: uid,
    isPublic: true,
    problemId: clip(sol.problemId || 'custom', 128),
    problemTitle: clip(sol.problemTitle, 200),
    problemStatement: clip(sol.problemStatement, 1200),
    rootCause: clip(sol.rootCause, 1000),
    targetUsers: clip(sol.targetUsers, 500),
    tiers: (sol.tiers || []).slice(0, 5),
    language: sol.language,
    source: clip(sol.source || 'Google Gemini AI (3-Tier Solution Blueprint)', 160),
    isSample: Boolean(sol.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { ...payload, id: ref.id, timestamp: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- TRACTOR & EQUIPMENT RENTAL MARKETPLACE ----------------
export async function saveEquipmentRental(
  input: {
    equipmentName: string;
    category: EquipmentRentalRecord['category'];
    brandModel?: string;
    horsepowerOrSpec?: string;
    rentalPrice: number;
    priceUnit: EquipmentRentalRecord['priceUnit'];
    availabilityStatus: EquipmentRentalRecord['availabilityStatus'];
    district: string;
    taluk?: string;
    village?: string;
    ownerName: string;
    contactInfo: string;
    description?: string;
    imageDataUrl?: string;
    operatorIncluded: boolean;
    isSample?: boolean;
  },
  editingId?: string | null
): Promise<void> {
  const uid = requireUid();
  const compactImg = input.imageDataUrl
    ? await compressImageForFirestore(input.imageDataUrl, 150000)
    : '';
  const safePrice = Math.min(1000000, Math.max(0, Number(input.rentalPrice || 0)));

  const commonFields = {
    equipmentName: clip(input.equipmentName, 140),
    category: input.category,
    brandModel: clip(input.brandModel, 100),
    horsepowerOrSpec: clip(input.horsepowerOrSpec, 100),
    rentalPrice: safePrice,
    priceUnit: input.priceUnit,
    availabilityStatus: input.availabilityStatus,
    district: clip(input.district, 60) || 'Villupuram',
    taluk: clip(input.taluk, 80),
    village: clip(input.village, 80),
    ownerName: clip(input.ownerName, 100) || 'Equipment Owner',
    contactInfo: clip(input.contactInfo, 80),
    description: clip(input.description, 1000),
    imageDataUrl: compactImg,
    operatorIncluded: Boolean(input.operatorIncluded),
  };

  if (editingId) {
    const path = `equipment_rentals/${editingId}`;
    try {
      await updateDoc(doc(db, 'equipment_rentals', editingId), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const path = 'equipment_rentals';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      isPublic: true,
      ...commonFields,
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteEquipmentRental(id: string): Promise<void> {
  requireUid();
  const path = `equipment_rentals/${id}`;
  try {
    await deleteDoc(doc(db, 'equipment_rentals', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- SEEDS MARKETPLACE ----------------
export async function saveSeedListing(
  input: {
    seedName: string;
    variety?: string;
    category: SeedListingRecord['category'];
    price: number;
    unit: SeedListingRecord['unit'];
    stockQuantity: number;
    stockUnit: string;
    germinationRate?: string;
    certifiedType: SeedListingRecord['certifiedType'];
    availabilityStatus: SeedListingRecord['availabilityStatus'];
    district: string;
    taluk?: string;
    village?: string;
    sellerName: string;
    sellerType: SeedListingRecord['sellerType'];
    contactInfo: string;
    description?: string;
    imageDataUrl?: string;
    isSample?: boolean;
  },
  editingId?: string | null
): Promise<void> {
  const uid = requireUid();
  const compactImg = input.imageDataUrl
    ? await compressImageForFirestore(input.imageDataUrl, 150000)
    : '';
  const safePrice = Math.min(1000000, Math.max(0, Number(input.price || 0)));
  const safeStock = Math.min(1000000, Math.max(0, Number(input.stockQuantity || 0)));

  const commonFields = {
    seedName: clip(input.seedName, 140),
    variety: clip(input.variety, 100),
    category: input.category,
    price: safePrice,
    unit: input.unit,
    stockQuantity: safeStock,
    stockUnit: clip(input.stockUnit || 'kg', 40) || 'kg',
    germinationRate: clip(input.germinationRate, 40),
    certifiedType: input.certifiedType,
    availabilityStatus: input.availabilityStatus,
    district: clip(input.district, 60) || 'Villupuram',
    taluk: clip(input.taluk, 80),
    village: clip(input.village, 80),
    sellerName: clip(input.sellerName, 100) || 'Seed Seller',
    sellerType: input.sellerType,
    contactInfo: clip(input.contactInfo, 80),
    description: clip(input.description, 1000),
    imageDataUrl: compactImg,
  };

  if (editingId) {
    const path = `seed_listings/${editingId}`;
    try {
      await updateDoc(doc(db, 'seed_listings', editingId), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const path = 'seed_listings';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      isPublic: true,
      ...commonFields,
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSeedListing(id: string): Promise<void> {
  requireUid();
  const path = `seed_listings/${id}`;
  try {
    await deleteDoc(doc(db, 'seed_listings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- AGRICULTURAL PRODUCTS MARKETPLACE ----------------
export async function saveAgriProduct(
  input: {
    productName: string;
    category: AgriProductRecord['category'];
    price: number;
    priceUnit: AgriProductRecord['priceUnit'];
    availableQuantity: number;
    quantityUnit: string;
    qualityGrade: AgriProductRecord['qualityGrade'];
    harvestDate?: string;
    availabilityStatus: AgriProductRecord['availabilityStatus'];
    district: string;
    taluk?: string;
    village?: string;
    sellerName: string;
    contactInfo: string;
    description?: string;
    imageDataUrl?: string;
    isSample?: boolean;
  },
  editingId?: string | null
): Promise<void> {
  const uid = requireUid();
  const compactImg = input.imageDataUrl
    ? await compressImageForFirestore(input.imageDataUrl, 150000)
    : '';
  const safePrice = Math.min(1000000, Math.max(0, Number(input.price || 0)));
  const safeQty = Math.min(1000000, Math.max(0, Number(input.availableQuantity || 0)));

  const commonFields = {
    productName: clip(input.productName, 140),
    category: input.category,
    price: safePrice,
    priceUnit: input.priceUnit,
    availableQuantity: safeQty,
    quantityUnit: clip(input.quantityUnit || 'kg', 40) || 'kg',
    qualityGrade: input.qualityGrade,
    harvestDate: clip(input.harvestDate, 20),
    availabilityStatus: input.availabilityStatus,
    district: clip(input.district, 60) || 'Villupuram',
    taluk: clip(input.taluk, 80),
    village: clip(input.village, 80),
    sellerName: clip(input.sellerName, 100) || 'Farmer Seller',
    contactInfo: clip(input.contactInfo, 80),
    description: clip(input.description, 1000),
    imageDataUrl: compactImg,
  };

  if (editingId) {
    const path = `agri_products/${editingId}`;
    try {
      await updateDoc(doc(db, 'agri_products', editingId), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const path = 'agri_products';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      isPublic: true,
      ...commonFields,
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAgriProduct(id: string): Promise<void> {
  requireUid();
  const path = `agri_products/${id}`;
  try {
    await deleteDoc(doc(db, 'agri_products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- MARKETPLACE & RENTAL ENQUIRIES ----------------
export async function createMarketplaceEnquiry(input: {
  enquiryType: MarketplaceEnquiryRecord['enquiryType'];
  listingId: string;
  listingTitle: string;
  sellerId: string;
  sellerName: string;
  buyerName: string;
  buyerContact: string;
  buyerDistrict: string;
  requestedQuantityOrDuration: string;
  preferredDate?: string;
  message: string;
}): Promise<void> {
  const uid = requireUid();
  const path = 'marketplace_enquiries';
  try {
    await addDoc(collection(db, path), {
      enquiryType: input.enquiryType,
      listingId: clip(input.listingId, 128),
      listingTitle: clip(input.listingTitle, 160),
      sellerId: clip(input.sellerId, 128),
      sellerName: clip(input.sellerName, 100),
      buyerId: uid,
      buyerName: clip(input.buyerName, 100) || 'Farmer',
      buyerContact: clip(input.buyerContact, 80),
      buyerDistrict: clip(input.buyerDistrict, 60) || 'Villupuram',
      requestedQuantityOrDuration: clip(input.requestedQuantityOrDuration, 100),
      preferredDate: clip(input.preferredDate, 20),
      message: clip(input.message, 1000),
      status: 'pending' as const,
      sellerReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToMarketplaceEnquiry(
  enquiryId: string,
  sellerReply: string,
  status: 'responded' | 'closed' = 'responded'
): Promise<void> {
  requireUid();
  const path = `marketplace_enquiries/${enquiryId}`;
  try {
    await updateDoc(doc(db, 'marketplace_enquiries', enquiryId), {
      sellerReply: clip(sellerReply, 1000),
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeMarketplaceEnquiry(enquiryId: string): Promise<void> {
  requireUid();
  const path = `marketplace_enquiries/${enquiryId}`;
  try {
    await updateDoc(doc(db, 'marketplace_enquiries', enquiryId), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMarketplaceEnquiry(enquiryId: string): Promise<void> {
  requireUid();
  const path = `marketplace_enquiries/${enquiryId}`;
  try {
    await deleteDoc(doc(db, 'marketplace_enquiries', enquiryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- DEMO SAMPLE DATA SEED & CLEAR IN FIRESTORE ----------------
export async function seedFirestoreDemoData(): Promise<number> {
  const uid = requireUid();
  await clearFirestoreDemoData();
  const today = new Date().toISOString().slice(0, 10);

  await saveFarmLocation({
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
    isSample: true,
  });

  await saveSoilProfile({
    district: 'Villupuram',
    taluk: 'Vikravandi',
    village: 'Mundiyampakkam',
    farmLocationName: 'Sample Demo Plot — Vikravandi Paddy Field',
    landAreaAcres: 4.68,
    soilType: 'Red Sandy Loam',
    irrigationType: 'Borewell / Open Well',
    waterAvailability: 'moderate',
    previousCrop: 'Groundnut',
    currentCrop: 'Paddy',
    notes: 'Sample hackathon demonstration profile. Not an official revenue or soil lab record.',
    isSample: true,
  });

  const sampleMarkets = [
    { crop: 'Paddy', variety: 'ADT-37 / Samba', district: 'Villupuram', market: 'Villupuram Regulated Market', minPrice: 2040, maxPrice: 2320, modalPrice: 2210 },
    { crop: 'Paddy', variety: 'Ponni', district: 'Villupuram', market: 'Tindivanam Regulated Market', minPrice: 2150, maxPrice: 2440, modalPrice: 2340 },
    { crop: 'Paddy', variety: 'CR-1009', district: 'Thanjavur', market: 'Kumbakonam Regulated Market', minPrice: 2080, maxPrice: 2380, modalPrice: 2260 },
    { crop: 'Groundnut', variety: 'TMV-7', district: 'Villupuram', market: 'Tindivanam Regulated Market', minPrice: 5900, maxPrice: 6650, modalPrice: 6320 },
    { crop: 'Small Onion', variety: 'Local Shallot', district: 'Dindigul', market: 'Oddanchatram Vegetable Market', minPrice: 3200, maxPrice: 4100, modalPrice: 3750 },
    { crop: 'Turmeric', variety: 'Erode Finger', district: 'Erode', market: 'Erode Turmeric Regulated Market', minPrice: 12400, maxPrice: 14800, modalPrice: 13650 },
  ];
  for (const m of sampleMarkets) {
    await saveMarketPrice({ ...m, date: today, isSample: true });
  }

  const sampleReports: Array<Parameters<typeof saveFarmerReport>[0]> = [
    {
      reporterLabel: 'Sample Farmer A (Demo)',
      category: 'rain_damage',
      title: 'Standing water in low-lying paddy nursery after evening rain',
      description: 'Drainage channels along the northern bund are blocked, causing 12 hours of stagnation in young Samba paddy seedlings.',
      district: 'Villupuram',
      village: 'Mundiyampakkam',
      crop: 'Paddy',
      date: today,
      isSample: true,
    },
    {
      reporterLabel: 'Sample Farmer B (Demo)',
      category: 'crop_disease',
      title: 'Brown oval spots spreading on paddy leaf blades',
      description: 'Noticed brown spots with pale margins across two acres after high humidity mornings; unsure whether fungal blast or brown spot.',
      district: 'Thanjavur',
      village: 'Papanasam',
      crop: 'Paddy',
      date: today,
      isSample: true,
    },
    {
      reporterLabel: 'Sample Farmer C (Demo)',
      category: 'market_price',
      title: 'Wide price gap between village broker and regulated market',
      description: 'Local traders offered 18% below Tindivanam regulated market rates because we did not know the morning mandi quote before loading.',
      district: 'Villupuram',
      village: 'Gingee',
      crop: 'Groundnut',
      date: today,
      isSample: true,
    },
    {
      reporterLabel: 'Sample Farmer D (Demo)',
      category: 'water_shortage',
      title: 'Borewell recharge drop forcing irregular irrigation timing',
      description: 'Three-phase power schedules plus uncertain rain forecasts make it hard to decide whether to run pumps before possible rain.',
      district: 'Erode',
      village: 'Gobichettipalayam',
      crop: 'Turmeric',
      date: today,
      isSample: true,
    },
  ];
  for (const r of sampleReports) {
    await saveFarmerReport(r);
  }

  const sampleInterviews: Array<Parameters<typeof saveFarmerInterview>[0]> = [
    {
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
      isSample: true,
    },
    {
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
      isSample: true,
    },
    {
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
      isSample: true,
    },
  ];
  for (const iv of sampleInterviews) {
    await saveFarmerInterview(iv);
  }

  // Optional Sample Demo Marketplace Listings (clearly labeled isSample: true)
  const sampleEquipment: Array<Parameters<typeof saveEquipmentRental>[0]> = [
    {
      equipmentName: 'Mahindra 575 DI Tractor + Rotavator (Sample Demo)',
      category: 'tractor',
      brandModel: 'Mahindra 575 DI XP Plus',
      horsepowerOrSpec: '47 HP · 6-ft Rotavator & Cultivator',
      rentalPrice: 950,
      priceUnit: 'per_hour',
      availabilityStatus: 'available',
      district: 'Villupuram',
      taluk: 'Vikravandi',
      village: 'Mundiyampakkam',
      ownerName: 'Sample Agro Rentals (Demo)',
      contactInfo: 'In-app Rental Enquiry (Demo)',
      description: 'Sample demo tractor listing with driver & rotavator attachment for wet paddy puddling and dry ploughing.',
      operatorIncluded: true,
      isSample: true,
    },
    {
      equipmentName: 'Kubota Paddy Combine Harvester (Sample Demo)',
      category: 'harvester',
      brandModel: 'Kubota DC-68G-HK',
      horsepowerOrSpec: '68 HP · Track Type Wet-Field Harvester',
      rentalPrice: 2400,
      priceUnit: 'per_acre',
      availabilityStatus: 'available',
      district: 'Thanjavur',
      taluk: 'Papanasam',
      village: 'Ayyampettai',
      ownerName: 'Cauvery Delta Custom Hiring (Demo)',
      contactInfo: 'In-app Rental Enquiry (Demo)',
      description: 'Sample demo track harvester suitable for Samba & Kuruvai paddy fields in Cauvery delta blocks.',
      operatorIncluded: true,
      isSample: true,
    },
  ];
  for (const eq of sampleEquipment) {
    await saveEquipmentRental(eq);
  }

  const sampleSeeds: Array<Parameters<typeof saveSeedListing>[0]> = [
    {
      seedName: 'ADT-37 Kuruvai Paddy Seeds (Sample Demo)',
      variety: 'ADT-37 (105 days short duration)',
      category: 'paddy',
      price: 48,
      unit: 'per_kg',
      stockQuantity: 450,
      stockUnit: 'kg',
      germinationRate: '88% (Lab Tested)',
      certifiedType: 'certified',
      availabilityStatus: 'in_stock',
      district: 'Thanjavur',
      taluk: 'Kumbakonam',
      village: 'Aduthurai',
      sellerName: 'Delta Farmers FPO Seed Bank (Demo)',
      sellerType: 'fpo_cooperative',
      contactInfo: 'In-app Seed Enquiry (Demo)',
      description: 'Sample demo certified short-duration paddy seed stock packed in moisture-sealed 25 kg bags.',
      isSample: true,
    },
    {
      seedName: 'TMV-7 Groundnut Kernel Seeds (Sample Demo)',
      variety: 'TMV-7 Bunch Type',
      category: 'oilseeds',
      price: 135,
      unit: 'per_kg',
      stockQuantity: 220,
      stockUnit: 'kg',
      germinationRate: '85%',
      certifiedType: 'truthfully_labelled',
      availabilityStatus: 'in_stock',
      district: 'Villupuram',
      taluk: 'Tindivanam',
      village: 'Olakkur',
      sellerName: 'Tindivanam Oilseed Growers Co-op (Demo)',
      sellerType: 'fpo_cooperative',
      contactInfo: 'In-app Seed Enquiry (Demo)',
      description: 'Sample demo red-loam adapted groundnut seed variety suitable for rainfed and irrigated sowing.',
      isSample: true,
    },
  ];
  for (const sd of sampleSeeds) {
    await saveSeedListing(sd);
  }

  const sampleProducts: Array<Parameters<typeof saveAgriProduct>[0]> = [
    {
      productName: 'Fresh Pollachi Green Coconuts (Sample Demo)',
      category: 'coconut',
      price: 18,
      priceUnit: 'per_piece',
      availableQuantity: 2500,
      quantityUnit: 'pieces',
      qualityGrade: 'farm_fresh',
      harvestDate: today,
      availabilityStatus: 'available',
      district: 'Coimbatore',
      taluk: 'Pollachi',
      village: 'Anaimalai',
      sellerName: 'Pollachi Coconut Growers Collective (Demo)',
      contactInfo: 'In-app Buyer Enquiry (Demo)',
      description: 'Sample demo direct-from-grove mature and tender coconuts available for wholesale and direct farm pickup.',
      isSample: true,
    },
    {
      productName: 'Erode Finger Turmeric — Cured & Polished (Sample Demo)',
      category: 'spices_turmeric',
      price: 13800,
      priceUnit: 'per_quintal',
      availableQuantity: 18,
      quantityUnit: 'quintals',
      qualityGrade: 'grade_a',
      harvestDate: today,
      availabilityStatus: 'available',
      district: 'Erode',
      taluk: 'Bhavani',
      village: 'Anthiyur',
      sellerName: 'Bhavani Turmeric Farmers Group (Demo)',
      contactInfo: 'In-app Buyer Enquiry (Demo)',
      description: 'Sample demo high-curcumin Erode turmeric fingers dried cleanly on farm yards for direct buyer procurement.',
      isSample: true,
    },
  ];
  for (const pr of sampleProducts) {
    await saveAgriProduct(pr);
  }

  return (
    2 +
    sampleMarkets.length +
    sampleReports.length +
    sampleInterviews.length +
    sampleEquipment.length +
    sampleSeeds.length +
    sampleProducts.length +
    (uid ? 0 : 0)
  );
}

export async function clearFirestoreDemoData(): Promise<number> {
  const uid = requireUid();
  const cols = [
    'farm_locations',
    'soil_information',
    'market_prices',
    'farmer_reports',
    'farmer_interviews',
    'empathy_maps',
    'identified_problems',
    'solutions',
    'equipment_rentals',
    'seed_listings',
    'agri_products',
  ];
  let removed = 0;
  for (const colName of cols) {
    try {
      const q = query(
        collection(db, colName),
        where('userId', '==', uid),
        where('isSample', '==', true)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        removed += snap.size;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colName);
    }
  }
  return removed;
}

// ---------------- REAL-TIME SUBSCRIPTION MANAGER ----------------
export interface FirestoreRealtimeState {
  farmLocations: FarmLocationRecord[];
  weatherAlerts: WeatherAlertItem[];
  marketPrices: MarketPriceRecord[];
  soilProfiles: LandSoilProfile[];
  photoAnalyses: PhotoAnalysisResult[];
  savedRecommendations: SavedCropRecommendation[];
  calendars: FarmingCalendarRecord[];
  reports: FarmerReportRecord[];
  interviews: FarmerInterviewRecord[];
  empathyMaps: EmpathyMapRecord[];
  problems: IdentifiedProblemRecord[];
  solutions: SolutionRecord[];
  equipmentRentals: EquipmentRentalRecord[];
  seedListings: SeedListingRecord[];
  agriProducts: AgriProductRecord[];
  sentEnquiries: MarketplaceEnquiryRecord[];
  receivedEnquiries: MarketplaceEnquiryRecord[];
}

export function subscribeAllUserCollections(
  uid: string,
  onUpdate: (partial: Partial<FirestoreRealtimeState>) => void
): () => void {
  const unsubs: Array<() => void> = [];

  const sortDesc = <T extends { timestamp: string }>(arr: T[]) =>
    arr.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Private collections (strictly queried with where('userId', '==', uid) matching firestore.rules!)
  const bindPrivate = <T extends { id: string; timestamp: string }>(
    colName: string,
    key: keyof FirestoreRealtimeState
  ) => {
    const q = query(collection(db, colName), where('userId', '==', uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            timestamp: toIso(data.updatedAt || data.createdAt),
          } as unknown as T;
        });
        onUpdate({ [key]: sortDesc(rows) });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, colName)
    );
    unsubs.push(unsub);
  };

  // Shared community/research/marketplace collections (strictly queried with where('isPublic', '==', true) matching firestore.rules!)
  const bindPublic = <T extends { id: string; timestamp: string }>(
    colName: string,
    key: keyof FirestoreRealtimeState
  ) => {
    const q = query(collection(db, colName), where('isPublic', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            timestamp: toIso(data.updatedAt || data.createdAt),
          } as unknown as T;
        });
        onUpdate({ [key]: sortDesc(rows) });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, colName)
    );
    unsubs.push(unsub);
  };

  const bindEnquiriesByRole = (
    field: 'buyerId' | 'sellerId',
    key: 'sentEnquiries' | 'receivedEnquiries'
  ) => {
    const q = query(collection(db, 'marketplace_enquiries'), where(field, '==', uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            timestamp: toIso(data.updatedAt || data.createdAt),
          } as unknown as MarketplaceEnquiryRecord;
        });
        onUpdate({ [key]: sortDesc(rows) });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'marketplace_enquiries')
    );
    unsubs.push(unsub);
  };

  bindPrivate<FarmLocationRecord>('farm_locations', 'farmLocations');
  bindPrivate<WeatherAlertItem>('weather_alerts', 'weatherAlerts');
  bindPrivate<LandSoilProfile>('soil_information', 'soilProfiles');
  bindPrivate<PhotoAnalysisResult>('image_analyses', 'photoAnalyses');
  bindPrivate<SavedCropRecommendation>('saved_recommendations', 'savedRecommendations');
  bindPrivate<FarmingCalendarRecord>('farming_calendars', 'calendars');

  bindPublic<MarketPriceRecord>('market_prices', 'marketPrices');
  bindPublic<FarmerReportRecord>('farmer_reports', 'reports');
  bindPublic<FarmerInterviewRecord>('farmer_interviews', 'interviews');
  bindPublic<EmpathyMapRecord>('empathy_maps', 'empathyMaps');
  bindPublic<IdentifiedProblemRecord>('identified_problems', 'problems');
  bindPublic<SolutionRecord>('solutions', 'solutions');

  bindPublic<EquipmentRentalRecord>('equipment_rentals', 'equipmentRentals');
  bindPublic<SeedListingRecord>('seed_listings', 'seedListings');
  bindPublic<AgriProductRecord>('agri_products', 'agriProducts');
  bindEnquiriesByRole('buyerId', 'sentEnquiries');
  bindEnquiriesByRole('sellerId', 'receivedEnquiries');

  return () => {
    unsubs.forEach((u) => u());
  };
}
