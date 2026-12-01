export type Language = 'en' | 'ta';

export type NavModuleId =
  | 'dashboard'
  | 'map'
  | 'weather'
  | 'markets'
  | 'land'
  | 'equipment'
  | 'seeds'
  | 'products'
  | 'photo-ai'
  | 'crops'
  | 'irrigation'
  | 'calendar'
  | 'assistant'
  | 'community'
  | 'empathy'
  | 'problems'
  | 'solutions'
  | 'reports'
  | 'settings';

export interface UnifiedDataRecord<T = unknown> {
  id: string;
  source: string;
  dataType: string;
  location: string;
  timestamp: string;
  data: T;
  sourceUrl: string;
  verificationStatus: 'verified_live' | 'farmer_submitted' | 'tnau_reference' | 'ai_generated' | 'sample_demo';
  isSample?: boolean;
  userId?: string;
}

export interface FarmerUser {
  id: string;
  name: string;
  phone?: string;
  email: string;
  role: 'small_farmer' | 'medium_farmer' | 'agri_worker' | 'student' | 'agri_officer';
  district: string;
  taluk: string;
  village: string;
  preferredLanguage: Language;
  createdAt: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface FarmLocationRecord {
  id: string;
  userId: string;
  name: string;
  district: string;
  taluk: string;
  village: string;
  lat: number;
  lng: number;
  boundary: LatLngPoint[];
  areaSqMeters: number;
  areaAcres: number;
  areaHectares: number;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface WeatherAlertItem {
  id: string;
  userId?: string;
  location: string;
  district: string;
  category:
    | 'heavy_rain'
    | 'moderate_rain'
    | 'high_temperature'
    | 'strong_wind'
    | 'dry_conditions'
    | 'irrigation_cue';
  severity: 'high' | 'medium' | 'low';
  titleEn: string;
  titleTa: string;
  messageEn: string;
  messageTa: string;
  metricSummary: string;
  source: string;
  sourceUrl: string;
  timestamp: string;
}

export interface WeatherPayload {
  location: string;
  district: string;
  lat: number;
  lng: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  timezone: string;
  current: {
    temperatureC: number;
    apparentTempC: number;
    humidityPct: number;
    precipitationMm: number;
    rainMm: number;
    windSpeedKmh: number;
    weatherCode: number;
    conditionLabelEn: string;
    conditionLabelTa: string;
    time: string;
  };
  hourly: Array<{
    time: string;
    temperatureC: number;
    rainProbabilityPct: number;
    precipitationMm: number;
    humidityPct: number;
    windSpeedKmh: number;
  }>;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipitationSumMm: number;
    rainProbabilityMaxPct: number;
    windSpeedMaxKmh: number;
    weatherCode: number;
    conditionLabelEn: string;
    conditionLabelTa: string;
  }>;
  alerts: WeatherAlertItem[];
}

export interface MarketPriceRecord {
  id: string;
  crop: string;
  variety: string;
  district: string;
  market: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: string;
  date: string;
  source: string;
  sourceUrl: string;
  verificationStatus: 'verified_live' | 'farmer_submitted' | 'sample_demo';
  timestamp: string;
  isSample?: boolean;
  userId?: string;
}

export interface LandSoilProfile {
  id: string;
  userId: string;
  district: string;
  taluk: string;
  village: string;
  farmLocationName: string;
  surveyNumber?: string;
  landAreaAcres: number;
  soilType: string;
  irrigationType: string;
  waterAvailability: 'abundant' | 'moderate' | 'scarce' | 'rainfed_only';
  previousCrop: string;
  currentCrop: string;
  notes?: string;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface PhotoAnalysisResult {
  id: string;
  userId: string;
  category: 'crop_leaf' | 'plant' | 'crop_disease' | 'pest' | 'soil' | 'field';
  district: string;
  language: Language;
  imageDataUrl: string;
  fileName: string;
  observations: string[];
  possibleCrop: string;
  visibleSymptoms: string[];
  possibleDiseaseOrPest: string;
  confidenceLevel: string;
  possibleCauses: string[];
  recommendedNextSteps: string[];
  preventionSuggestions: string[];
  expertConfirmationRecommended: boolean;
  expertConfirmationReason: string;
  soilLabTestingNotice?: string;
  disclaimer: string;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface CropRecommendationItem {
  cropName: string;
  reason: string;
  suitableSeason: string;
  waterRequirements: string;
  expectedDuration: string;
  risks: string[];
  supportingDataSources: string[];
}

export interface SavedCropRecommendation {
  id: string;
  userId: string;
  district: string;
  soilType: string;
  farmAreaAcres: number;
  waterAvailability: string;
  season: string;
  preferences: string;
  verifiedWeatherContext: string;
  recommendations: CropRecommendationItem[];
  disclaimer: string;
  language: Language;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface IrrigationAdviceResult {
  recommendation: 'Irrigate Today' | 'Postpone Irrigation' | 'Light Irrigation / Inspect First' | string;
  urgency: 'low' | 'moderate' | 'high';
  reason: string;
  rainForecastConsideration: string;
  waterSavingSuggestions: string[];
  sensorDisclaimer: string;
  verifiedWeatherUsed: {
    next24hRainMm: number;
    next24hRainProbMax: number;
    next72hRainMm: number;
    currentTempC: number;
    humidityPct: number;
    source: string;
    fetchedAt: string;
  };
  timestamp: string;
}

export interface CalendarTask {
  id: string;
  dayOffset: number;
  dueDate: string;
  stage: 'sowing' | 'irrigation' | 'fertilizer' | 'inspection' | 'pest_monitoring' | 'harvesting';
  title: string;
  description: string;
  weatherNote?: string;
  completed: boolean;
}

export interface FarmingCalendarRecord {
  id: string;
  userId: string;
  crop: string;
  district: string;
  sowingDate: string;
  tasks: CalendarTask[];
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface FarmerReportRecord {
  id: string;
  userId: string;
  reporterLabel: string;
  category:
    | 'rain_damage'
    | 'pest_attack'
    | 'crop_disease'
    | 'water_shortage'
    | 'market_price'
    | 'soil_problem'
    | 'fertilizer_problem'
    | 'other';
  title: string;
  description: string;
  district: string;
  village: string;
  crop: string;
  imageDataUrl?: string;
  lat?: number;
  lng?: number;
  date: string;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface FarmerInterviewRecord {
  id: string;
  userId: string;
  farmerNameOrId: string;
  district: string;
  village: string;
  farmSizeAcres: number;
  crop: string;
  mainProblem: string;
  answers: {
    dailyChallenges: string;
    weatherAndWaterImpact: string;
    marketExperience: string;
    informationSources: string;
    hopesAndNeeds: string;
  };
  date: string;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface EmpathyPoint {
  text: string;
  evidenceType: 'actual_interview' | 'research_evidence' | 'ai_interpretation';
  sourceRef: string;
}

export interface EmpathyMapRecord {
  id: string;
  userId: string;
  title: string;
  interviewCount: number;
  interviewIds: string[];
  targetUsersSummary: string;
  thinks: EmpathyPoint[];
  feels: EmpathyPoint[];
  says: EmpathyPoint[];
  does: EmpathyPoint[];
  summaryNote: string;
  language: Language;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface IdentifiedProblemRecord {
  id: string;
  title: string;
  category: string;
  frequencyCount: number;
  usersAffected: number;
  severityScore: number; // 1-10
  urgencyScore: number; // 1-10
  feasibilityScore: number; // 1-10
  priorityScore: number; // Computed transparently from actual DB records
  affectedRegions: string[];
  affectedCrops: string[];
  possibleRootCauses: string[];
  evidenceSummary: string;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface SolutionTier {
  level: 'simple' | 'technology_based' | 'innovative';
  title: string;
  proposedSolution: string;
  technicalImplementation: string;
  expectedBenefit: string;
  limitations: string;
  feasibility: string;
}

export interface SolutionRecord {
  id: string;
  userId: string;
  problemId: string;
  problemTitle: string;
  problemStatement: string;
  rootCause: string;
  targetUsers: string;
  tiers: SolutionTier[];
  language: Language;
  source: string;
  timestamp: string;
  isSample?: boolean;
}

export interface IntegrationStatusItem {
  id: string;
  name: string;
  category: string;
  status: 'connected' | 'requires_key' | 'reference_only' | 'error';
  lastSuccessfulRequest: string | null;
  errorMessage: string | null;
  dataAvailability: string;
  sourceUrl: string;
}

export interface WeatherHistoryRecord {
  id: string;
  farmId: string;
  district: string;
  location: string;
  latitude: number;
  longitude: number;
  temperature: number;
  humidity: number;
  rainfall: number;
  rainProbability: number;
  windSpeed: number;
  weatherCondition: string;
  forecastDate: string;
  source: string;
  fetchedAt: string;
}

export interface StoredWeatherAlertRecord extends WeatherAlertItem {
  farmId: string;
  status: 'active' | 'acknowledged' | 'resolved';
}

export interface MapsGroundedPlace {
  title: string;
  uri: string;
  snippets: string[];
}

export interface MapsGroundingResponse {
  text: string;
  places: MapsGroundedPlace[];
  query: string;
  lat: number;
  lng: number;
  source: string;
  fetchedAt: string;
}

export interface AgriChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  modelUsed?: string;
}

export type EquipmentCategory =
  | 'tractor'
  | 'rotavator'
  | 'harvester'
  | 'power_tiller'
  | 'sprayer'
  | 'seed_drill'
  | 'cultivator'
  | 'thresher'
  | 'water_pump'
  | 'other';

export interface EquipmentRentalRecord {
  id: string;
  userId: string;
  isPublic: boolean;
  equipmentName: string;
  category: EquipmentCategory;
  brandModel?: string;
  horsepowerOrSpec?: string;
  rentalPrice: number;
  priceUnit: 'per_hour' | 'per_day' | 'per_acre';
  availabilityStatus: 'available' | 'booked' | 'unavailable';
  district: string;
  taluk?: string;
  village?: string;
  ownerName: string;
  contactInfo: string;
  description?: string;
  imageDataUrl?: string;
  operatorIncluded: boolean;
  isSample?: boolean;
  timestamp: string;
}

export type SeedCategory =
  | 'paddy'
  | 'millets'
  | 'pulses'
  | 'oilseeds'
  | 'vegetables'
  | 'fruits'
  | 'cotton_sugarcane'
  | 'fodder'
  | 'other';

export interface SeedListingRecord {
  id: string;
  userId: string;
  isPublic: boolean;
  seedName: string;
  variety?: string;
  category: SeedCategory;
  price: number;
  unit: 'per_kg' | 'per_packet' | 'per_5kg_bag' | 'per_25kg_bag';
  stockQuantity: number;
  stockUnit: string;
  germinationRate?: string;
  certifiedType: 'certified' | 'truthfully_labelled' | 'traditional_heirloom' | 'farmer_saved';
  availabilityStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  district: string;
  taluk?: string;
  village?: string;
  sellerName: string;
  sellerType: 'farmer' | 'fpo_cooperative' | 'agro_dealer' | 'nursery';
  contactInfo: string;
  description?: string;
  imageDataUrl?: string;
  isSample?: boolean;
  timestamp: string;
}

export type AgriProductCategory =
  | 'vegetables'
  | 'fruits'
  | 'paddy'
  | 'coconut'
  | 'groundnut'
  | 'pulses_grains'
  | 'spices_turmeric'
  | 'sugarcane_jaggery'
  | 'other';

export interface AgriProductRecord {
  id: string;
  userId: string;
  isPublic: boolean;
  productName: string;
  category: AgriProductCategory;
  price: number;
  priceUnit: 'per_kg' | 'per_quintal' | 'per_tonne' | 'per_piece' | 'per_bunch' | 'per_bag';
  availableQuantity: number;
  quantityUnit: string;
  qualityGrade: 'farm_fresh' | 'organic' | 'grade_a' | 'standard';
  harvestDate?: string;
  availabilityStatus: 'available' | 'limited' | 'sold_out';
  district: string;
  taluk?: string;
  village?: string;
  sellerName: string;
  contactInfo: string;
  description?: string;
  imageDataUrl?: string;
  isSample?: boolean;
  timestamp: string;
}

export interface MarketplaceEnquiryRecord {
  id: string;
  enquiryType: 'equipment_rental' | 'seed_enquiry' | 'product_enquiry';
  listingId: string;
  listingTitle: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  buyerContact: string;
  buyerDistrict: string;
  requestedQuantityOrDuration: string;
  preferredDate?: string;
  message: string;
  status: 'pending' | 'responded' | 'closed';
  sellerReply?: string;
  timestamp: string;
}


