import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  Brain,
  CalendarDays,
  Camera,
  CloudRain,
  Compass,
  Droplets,
  FileText,
  Layers,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Play,
  Settings,
  ShoppingBasket,
  Sprout,
  Store,
  Tractor,
  Users,
  Wheat,
  X,
} from 'lucide-react';
import { AgriProductsView } from './components/AgriProductsView';
import { CommunityReportsView } from './components/CommunityReportsView';
import { CropAdvisorView } from './components/CropAdvisorView';
import { DashboardView } from './components/DashboardView';
import { DemoWalkthroughDrawer } from './components/DemoWalkthroughDrawer';
import { EmpathyMapView } from './components/EmpathyMapView';
import { EquipmentRentalView } from './components/EquipmentRentalView';
import { FarmingCalendarView } from './components/FarmingCalendarView';
import { FarmMapView } from './components/FarmMapView';
import { IrrigationAdvisorView } from './components/IrrigationAdvisorView';
import { LandSoilView } from './components/LandSoilView';
import { MarketPricesView } from './components/MarketPricesView';
import { PhotoAnalysisView } from './components/PhotoAnalysisView';
import { ProblemIntelligenceView } from './components/ProblemIntelligenceView';
import { ReportsView } from './components/ReportsView';
import { SeedsMarketplaceView } from './components/SeedsMarketplaceView';
import { SettingsStatusView } from './components/SettingsStatusView';
import { SolutionsView } from './components/SolutionsView';
import { WeatherView } from './components/WeatherView';
import { GROUP_LABELS, NAV_LABELS, t } from './data/i18n';
import { getDistrictByName, TAMIL_NADU_DISTRICTS } from './data/tamilNadu';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import { apiRequest } from './lib/api';
import {
  ensureUserProfile,
  logWeatherAlert,
  subscribeAllUserCollections,
  type FirestoreRealtimeState,
} from './lib/firestoreStore';
import type {
  FarmerUser,
  FarmLocationRecord,
  IdentifiedProblemRecord,
  IntegrationStatusItem,
  Language,
  NavModuleId,
  WeatherPayload,
} from './types';

const MODULE_ICONS: Record<NavModuleId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  map: MapIcon,
  weather: CloudRain,
  markets: Store,
  land: Layers,
  equipment: Tractor,
  seeds: Wheat,
  products: ShoppingBasket,
  'photo-ai': Camera,
  crops: Sprout,
  irrigation: Droplets,
  calendar: CalendarDays,
  assistant: MessageSquare,
  community: MessageSquare,
  empathy: Users,
  problems: Brain,
  solutions: Lightbulb,
  reports: FileText,
  settings: Settings,
};

const SIDEBAR_ORDER: NavModuleId[] = [
  'dashboard',
  'map',
  'weather',
  'markets',
  'land',
  'equipment',
  'seeds',
  'products',
  'photo-ai',
  'crops',
  'irrigation',
  'calendar',
  'community',
  'empathy',
  'problems',
  'solutions',
  'reports',
  'settings',
];

const EMPTY_FS_STATE: FirestoreRealtimeState = {
  farmLocations: [],
  weatherAlerts: [],
  marketPrices: [],
  soilProfiles: [],
  photoAnalyses: [],
  savedRecommendations: [],
  calendars: [],
  reports: [],
  interviews: [],
  empathyMaps: [],
  problems: [],
  solutions: [],
  equipmentRentals: [],
  seedListings: [],
  agriProducts: [],
  sentEnquiries: [],
  receivedEnquiries: [],
};

function countCollection(arr: Array<{ isSample?: boolean }>) {
  const sample = arr.filter((i) => Boolean(i.isSample)).length;
  return { total: arr.length, live: arr.length - sample, sample };
}

export function App() {
  const [activeModule, setActiveModule] = useState<NavModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [selectedDistrict, setSelectedDistrict] = useState('Villupuram');
  const [includeSampleDemo, setIncludeSampleDemo] = useState(false);

  // Firebase Auth State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<FarmerUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeFarm, setActiveFarm] = useState<FarmLocationRecord | null>(null);
  const [preselectedProblem, setPreselectedProblem] = useState<IdentifiedProblemRecord | null>(null);

  // Live Weather State (Open-Meteo via Express)
  const [weather, setWeather] = useState<WeatherPayload | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  // Real-Time Firestore State
  const [fsState, setFsState] = useState<FirestoreRealtimeState>(EMPTY_FS_STATE);
  const [integrations, setIntegrations] = useState<IntegrationStatusItem[]>([]);
  const weatherAlertsRef = useRef(fsState.weatherAlerts);
  weatherAlertsRef.current = fsState.weatherAlerts;

  const isSignedIn = Boolean(firebaseUser);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      setUserProfile(null);
      setActiveFarm(null);
      setFsState(EMPTY_FS_STATE);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  // Listen to Firebase Auth state changes and subscribe to Firestore collections ONLY when authenticated
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setUserProfile(null);
        setFsState(EMPTY_FS_STATE);
        return;
      }

      try {
        const profile = await ensureUserProfile(
          fbUser.uid,
          fbUser.email || '',
          fbUser.displayName || 'Farmer',
          'en'
        );
        setUserProfile(profile);
        if (profile.district) setSelectedDistrict(profile.district);
        if (profile.preferredLanguage) setLanguage(profile.preferredLanguage);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load farmer profile.');
      }

      unsubFirestore = subscribeAllUserCollections(fbUser.uid, (partial) => {
        setFsState((prev) => ({ ...prev, ...partial }));
      });
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  // Load Integration Statuses for Reports & System diagnostics
  const refreshIntegrations = useCallback(async () => {
    try {
      const res = await apiRequest<{ integrations: IntegrationStatusItem[] }>('/api/integrations/status');
      setIntegrations(res.integrations || []);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    refreshIntegrations();
  }, [refreshIntegrations]);

  // Fetch Live Weather & deduplicated Firestore alert logging
  const fetchWeather = useCallback(
    async (lat?: number, lng?: number, districtOverride?: string, label?: string) => {
      const distName = districtOverride || selectedDistrict;
      const distInfo = getDistrictByName(distName);
      const targetLat = typeof lat === 'number' ? lat : distInfo.lat;
      const targetLng = typeof lng === 'number' ? lng : distInfo.lng;
      const locLabel = label || `${distInfo.name}, Tamil Nadu`;

      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const qs = new URLSearchParams({
          lat: String(targetLat),
          lng: String(targetLng),
          district: distInfo.name,
          location: locLabel,
        });
        const data = await apiRequest<WeatherPayload>(`/api/weather?${qs.toString()}`);
        setWeather(data);

        // Log fresh real weather alerts to Firestore when signed in (deduplicated within 30 min)
        if (auth.currentUser && data.alerts.length > 0) {
          const existing = weatherAlertsRef.current;
          for (const alert of data.alerts) {
            const recentDup = existing.some(
              (a) =>
                a.district === alert.district &&
                a.category === alert.category &&
                Date.now() - new Date(a.timestamp).getTime() < 30 * 60 * 1000
            );
            if (!recentDup) {
              logWeatherAlert(alert).catch(() => {});
            }
          }
        }
      } catch (err) {
        setWeatherError(err instanceof Error ? err.message : 'Weather API unreachable');
      } finally {
        setWeatherLoading(false);
      }
    },
    [selectedDistrict]
  );

  useEffect(() => {
    if (activeFarm && activeFarm.district === selectedDistrict) {
      fetchWeather(activeFarm.lat, activeFarm.lng, activeFarm.district, activeFarm.name);
    } else {
      fetchWeather(undefined, undefined, selectedDistrict);
    }
  }, [selectedDistrict, activeFarm, fetchWeather]);

  // Real-time Firestore Collection Counts (17 provisioned Firestore collections)
  const collectionCounts = useMemo(() => {
    const enquiryIds = new Set([
      ...fsState.sentEnquiries.map((e) => e.id),
      ...fsState.receivedEnquiries.map((e) => e.id),
    ]);
    return {
      users: { total: userProfile ? 1 : 0, live: userProfile ? 1 : 0, sample: 0 },
      farm_locations: countCollection(fsState.farmLocations),
      weather_alerts: { total: fsState.weatherAlerts.length, live: fsState.weatherAlerts.length, sample: 0 },
      market_prices: countCollection(fsState.marketPrices),
      soil_information: countCollection(fsState.soilProfiles),
      image_analyses: countCollection(fsState.photoAnalyses),
      saved_recommendations: countCollection(fsState.savedRecommendations),
      farming_calendars: countCollection(fsState.calendars),
      farmer_reports: countCollection(fsState.reports),
      farmer_interviews: countCollection(fsState.interviews),
      empathy_maps: countCollection(fsState.empathyMaps),
      identified_problems: countCollection(fsState.problems),
      solutions: countCollection(fsState.solutions),
      equipment_rentals: countCollection(fsState.equipmentRentals),
      seed_listings: countCollection(fsState.seedListings),
      agri_products: countCollection(fsState.agriProducts),
      marketplace_enquiries: { total: enquiryIds.size, live: enquiryIds.size, sample: 0 },
    };
  }, [fsState, userProfile]);

  const handleSelectDistrict = (district: string) => {
    setSelectedDistrict(district);
    if (activeFarm && activeFarm.district !== district) {
      setActiveFarm(null);
    }
  };

  const handleNavigate = (mod: NavModuleId) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const groups: Array<'core' | 'marketplace' | 'ai' | 'hackathon' | 'system'> = [
    'core',
    'marketplace',
    'ai',
    'hackathon',
    'system',
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E4E7DF]">
      <div className="px-5 py-5 border-b border-[#E4E7DF] flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="text-left flex items-center gap-2.5 cursor-pointer"
        >
          <span className="h-8 w-8 rounded-lg bg-[#1B5E3A] text-white flex items-center justify-center shrink-0">
            <Compass className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-[#18221C] leading-tight whitespace-nowrap">
              {t('brand', language)}
            </p>
            <p className="text-[11px] text-[#5E6E63] leading-tight">Tamil Nadu</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-[#5E6E63] cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp) => {
          const items = SIDEBAR_ORDER.filter((id) => NAV_LABELS[id].group === grp);
          return (
            <div key={grp}>
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-[#76857B]">
                {GROUP_LABELS[grp][language]}
              </p>
              <div className="space-y-0.5">
                {items.map((id) => {
                  const Icon = MODULE_ICONS[id];
                  const active = activeModule === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigate(id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#EAF3ED] text-[#154B2E] font-semibold'
                          : 'text-[#4E5D53] hover:bg-[#F4F6F1] hover:text-[#18221C]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{NAV_LABELS[id][language]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E4E7DF] text-[11px] text-[#5E6E63]">
        {isSignedIn && userProfile ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              className="text-left min-w-0 cursor-pointer hover:text-[#18221C]"
            >
              <p className="font-semibold text-[#18221C] truncate">{userProfile.name}</p>
              <p className="text-[10px] text-[#1B5E3A] truncate">Firebase Synced</p>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authBusy}
              className="inline-flex items-center gap-1 text-[#5E6E63] hover:text-[#B91C1C] whitespace-nowrap cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSignIn}
            disabled={authBusy || !authReady}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1B5E3A] bg-[#F0FDF4] px-2.5 py-2 text-xs font-semibold text-[#154B2E] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" />
            {authBusy ? 'Signing In...' : 'Sign in with Google'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8F5] text-[#18221C]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 h-full">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-black/35"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-[#E4E7DF] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#E4E7DF] text-[#18221C] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="font-semibold text-[#18221C] whitespace-nowrap">
                {NAV_LABELS[activeModule][language]}
              </span>
              <span className="text-[#94A39A]" aria-hidden="true">/</span>
              <select
                aria-label="Select Tamil Nadu District"
                value={selectedDistrict}
                onChange={(e) => handleSelectDistrict(e.target.value)}
                className="bg-transparent text-[#4E5D53] font-medium focus:outline-none cursor-pointer truncate max-w-[160px]"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {language === 'ta' ? `${d.tamilName} (${d.name})` : d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-[#ECEFE8]">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  language === 'en' ? 'bg-white text-[#18221C]' : 'text-[#4E5D53]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ta')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  language === 'ta' ? 'bg-white text-[#18221C]' : 'text-[#4E5D53]'
                }`}
              >
                தமிழ்
              </button>
            </div>

            {!isSignedIn && authReady && (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-[#1B5E3A]" />
                <span className="hidden md:inline">Sign in with Google</span>
                <span className="md:hidden">Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('demoMode', language)}</span>
              <span className="sm:hidden">Demo</span>
            </button>
          </div>
        </header>

        {authError && (
          <div className="bg-[#FEF2F2] border-b border-[#FECACA] px-6 py-2 text-xs text-[#991B1B] flex items-center justify-between">
            <span>{authError}</span>
            <button type="button" onClick={() => setAuthError(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeModule === 'dashboard' && (
            <DashboardView
              language={language}
              user={userProfile}
              selectedDistrict={selectedDistrict}
              activeFarm={activeFarm}
              weather={weather}
              weatherLoading={weatherLoading}
              weatherError={weatherError}
              onRefreshWeather={() =>
                fetchWeather(
                  activeFarm?.lat,
                  activeFarm?.lng,
                  activeFarm?.district || selectedDistrict,
                  activeFarm?.name
                )
              }
              recentAnalyses={fsState.photoAnalyses}
              recentReports={fsState.reports}
              marketPrices={
                includeSampleDemo
                  ? fsState.marketPrices
                  : fsState.marketPrices.filter((m) => !m.isSample)
              }
              onNavigate={handleNavigate}
            />
          )}

          {activeModule === 'map' && (
            <FarmMapView
              language={language}
              selectedDistrict={selectedDistrict}
              onSelectDistrict={handleSelectDistrict}
              farmLocations={fsState.farmLocations}
              activeFarm={activeFarm}
              onSelectActiveFarm={setActiveFarm}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
              onFetchLocationWeather={(lat, lng, district, label) =>
                fetchWeather(lat, lng, district, label)
              }
              weather={weather}
            />
          )}

          {activeModule === 'weather' && (
            <WeatherView
              language={language}
              selectedDistrict={selectedDistrict}
              onSelectDistrict={handleSelectDistrict}
              weather={weather}
              alertHistory={fsState.weatherAlerts}
              loading={weatherLoading}
              error={weatherError}
              onRefresh={() =>
                fetchWeather(
                  activeFarm?.lat,
                  activeFarm?.lng,
                  activeFarm?.district || selectedDistrict,
                  activeFarm?.name
                )
              }
            />
          )}

          {activeModule === 'markets' && (
            <MarketPricesView
              language={language}
              selectedDistrict={selectedDistrict}
              includeSampleDemo={includeSampleDemo}
              storedMarketPrices={fsState.marketPrices}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'land' && (
            <LandSoilView
              language={language}
              selectedDistrict={selectedDistrict}
              activeFarm={activeFarm}
              weather={weather}
              profiles={fsState.soilProfiles}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'equipment' && (
            <EquipmentRentalView
              language={language}
              selectedDistrict={selectedDistrict}
              rentals={fsState.equipmentRentals}
              sentEnquiries={fsState.sentEnquiries}
              receivedEnquiries={fsState.receivedEnquiries}
              user={userProfile}
              currentUid={firebaseUser?.uid || null}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'seeds' && (
            <SeedsMarketplaceView
              language={language}
              selectedDistrict={selectedDistrict}
              seeds={fsState.seedListings}
              sentEnquiries={fsState.sentEnquiries}
              receivedEnquiries={fsState.receivedEnquiries}
              user={userProfile}
              currentUid={firebaseUser?.uid || null}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'products' && (
            <AgriProductsView
              language={language}
              selectedDistrict={selectedDistrict}
              products={fsState.agriProducts}
              sentEnquiries={fsState.sentEnquiries}
              receivedEnquiries={fsState.receivedEnquiries}
              user={userProfile}
              currentUid={firebaseUser?.uid || null}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'photo-ai' && (
            <PhotoAnalysisView
              language={language}
              selectedDistrict={selectedDistrict}
              analyses={fsState.photoAnalyses}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'crops' && (
            <CropAdvisorView
              language={language}
              selectedDistrict={selectedDistrict}
              weather={weather}
              latestSoilProfile={fsState.soilProfiles[0] || null}
              savedRecommendations={fsState.savedRecommendations}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'irrigation' && (
            <IrrigationAdvisorView
              language={language}
              selectedDistrict={selectedDistrict}
              activeFarm={activeFarm}
            />
          )}

          {activeModule === 'calendar' && (
            <FarmingCalendarView
              language={language}
              selectedDistrict={selectedDistrict}
              weather={weather}
              calendars={fsState.calendars}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'community' && (
            <CommunityReportsView
              language={language}
              selectedDistrict={selectedDistrict}
              reports={fsState.reports}
              user={userProfile}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'empathy' && (
            <EmpathyMapView
              language={language}
              selectedDistrict={selectedDistrict}
              interviews={fsState.interviews}
              empathyMaps={fsState.empathyMaps}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'problems' && (
            <ProblemIntelligenceView
              language={language}
              interviews={fsState.interviews}
              reports={fsState.reports}
              marketCount={fsState.marketPrices.length}
              problems={fsState.problems}
              weather={weather}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
              onSendToSolutions={(problem) => {
                setPreselectedProblem(problem);
                handleNavigate('solutions');
              }}
            />
          )}

          {activeModule === 'solutions' && (
            <SolutionsView
              language={language}
              problems={fsState.problems}
              solutions={fsState.solutions}
              preselectedProblem={preselectedProblem}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
            />
          )}

          {activeModule === 'reports' && (
            <ReportsView
              language={language}
              snapshot={{
                district: selectedDistrict,
                weather,
                interviews: fsState.interviews,
                empathyMaps: fsState.empathyMaps,
                problems: fsState.problems,
                solutions: fsState.solutions,
                reports: fsState.reports,
                farmLocations: fsState.farmLocations,
                soilProfiles: fsState.soilProfiles,
                marketPrices: fsState.marketPrices,
                photoAnalyses: fsState.photoAnalyses,
                savedRecommendations: fsState.savedRecommendations,
                integrations,
                collections: collectionCounts,
              }}
            />
          )}

          {activeModule === 'settings' && (
            <SettingsStatusView
              language={language}
              onChangeLanguage={setLanguage}
              user={userProfile}
              isSignedIn={isSignedIn}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onProfileSaved={(updated) => setUserProfile(updated)}
              collections={collectionCounts}
              onIntegrationsUpdated={setIntegrations}
            />
          )}
        </main>

        {/* Quiet Minimal Footer */}
        <footer className="border-t border-[#E4E7DF] bg-white px-6 py-3.5 text-xs text-[#5E6E63] flex flex-wrap items-center justify-between gap-2">
          <span>Uzhavan Connect · From Land Data to Smart Farming Decisions</span>
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className="inline-flex items-center gap-1.5 hover:text-[#18221C] cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5 text-[#1B5E3A]" />
            <span>Firebase & Integration Status</span>
          </button>
        </footer>
      </div>

      {/* Hackathon 14-Step Demo Walkthrough Drawer */}
      <DemoWalkthroughDrawer
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        onNavigate={handleNavigate}
        includeSampleDemo={includeSampleDemo}
        onToggleSampleDemo={setIncludeSampleDemo}
        isSignedIn={isSignedIn}
        onSignIn={handleSignIn}
      />
    </div>
  );
}

export default App;
