import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Database,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { getDistrictByName, TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { FIREBASE_META, getFirestoreConnectionStatus } from '../firebase';
import { apiRequest, formatTimestamp } from '../lib/api';
import { updateUserProfile } from '../lib/firestoreStore';
import type { FarmerUser, IntegrationStatusItem, Language } from '../types';

interface SettingsStatusViewProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  user: FarmerUser | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onProfileSaved: (updated: FarmerUser) => void;
  collections: Record<string, { total: number; live: number; sample: number }>;
  onIntegrationsUpdated: (items: IntegrationStatusItem[]) => void;
}

const PIPELINE_STEPS = [
  'External Sources (Open-Meteo, OSM, RainViewer, Agmarknet)',
  'Express API Layer (/api/*)',
  'Validation & Normalization',
  'Timestamp & Source Tagging',
  'Firebase Firestore (Eight-Pillar Rules)',
  'Server-Side Gemini AI',
  'Bilingual EN/தமிழ் Dashboard',
];

export const SettingsStatusView: React.FC<SettingsStatusViewProps> = ({
  language,
  onChangeLanguage,
  user,
  isSignedIn,
  onSignIn,
  onSignOut,
  onProfileSaved,
  collections,
  onIntegrationsUpdated,
}) => {
  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState<FarmerUser['role']>(user?.role || 'small_farmer');
  const [district, setDistrict] = useState(user?.district || 'Villupuram');
  const [taluk, setTaluk] = useState(user?.taluk || '');
  const [village, setVillage] = useState(user?.village || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationStatusItem[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setRole(user.role);
      setDistrict(user.district || 'Villupuram');
      setTaluk(user.taluk || '');
      setVillage(user.village || '');
    }
  }, [user]);

  const fetchStatus = async (probe = false) => {
    setProbing(true);
    try {
      const res = await apiRequest<{
        integrations: IntegrationStatusItem[];
        checkedAt: string;
      }>(`/api/integrations/status${probe ? '?probe=true' : ''}`);
      setIntegrations(res.integrations);
      onIntegrationsUpdated(res.integrations);
      setCheckedAt(res.checkedAt);
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    fetchStatus(false);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await updateUserProfile({
        name: name.trim() || user.name,
        role,
        district,
        taluk: taluk.trim(),
        village: village.trim(),
        preferredLanguage: language,
      });
      onProfileSaved({
        ...user,
        name: name.trim() || user.name,
        role,
        district,
        taluk: taluk.trim(),
        village: village.trim(),
        preferredLanguage: language,
      });
      setProfileMsg('Farmer profile updated in Firebase Firestore.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const statusColor = (status: IntegrationStatusItem['status']) => {
    if (status === 'connected') return 'text-[#15803D] font-semibold';
    if (status === 'requires_key') return 'text-[#B45309] font-semibold';
    if (status === 'reference_only') return 'text-[#4E5D53] font-semibold';
    return 'text-[#B91C1C] font-semibold';
  };

  const distInfo = getDistrictByName(district);
  const fsStatus = getFirestoreConnectionStatus();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'அமைப்புகள், கணக்கு & இணைப்பு நிலை' : 'Settings, Firebase Account & Integration Status'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          Manage your Firebase Google account, edit your Tamil Nadu farm profile, test live API integrations, and inspect real-time Firestore collections.
        </p>
      </div>

      {/* Farmer Account + Firebase Connection Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18221C] flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#1B5E3A]" />
              Firebase Farmer Account & Privacy Isolation
            </h2>
            {isSignedIn && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            )}
          </div>

          {isSignedIn && user ? (
            <form onSubmit={handleSaveProfile} className="space-y-3 text-sm">
              <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                Signed in via Firebase Google Auth ({user.email}). Private farm plots, soil profiles, photo analyses, and calendars are protected by UID ownership rules.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#4E5D53] mb-1">Display Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#4E5D53] mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as FarmerUser['role'])}
                    className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm"
                  >
                    <option value="small_farmer">Small Farmer</option>
                    <option value="medium_farmer">Medium Farmer</option>
                    <option value="agri_worker">Agricultural Worker</option>
                    <option value="student">Agriculture Student</option>
                    <option value="agri_officer">Agricultural Officer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#4E5D53] mb-1">Primary District</label>
                  <select
                    value={district}
                    onChange={(e) => {
                      setDistrict(e.target.value);
                      const d = getDistrictByName(e.target.value);
                      setTaluk(d.majorTaluks[0] || '');
                    }}
                    className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm"
                  >
                    {TAMIL_NADU_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name} ({d.tamilName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#4E5D53] mb-1">Taluk</label>
                  <select
                    value={taluk}
                    onChange={(e) => setTaluk(e.target.value)}
                    className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select Taluk</option>
                    {distInfo.majorTaluks.map((tk) => (
                      <option key={tk} value={tk}>{tk}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#4E5D53] mb-1">Village (Optional)</label>
                <input
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="Enter village name"
                  className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                />
              </div>

              {profileMsg && (
                <p className="text-xs text-[#15803D]">{profileMsg}</p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingProfile ? 'Saving Profile...' : 'Save Farmer Profile'}
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-[#4E5D53] leading-relaxed">
                Sign in with your Google account via Firebase Authentication to persist farm plots, land & soil records, AI photo analyses, crop calendars, farmer interviews, and hackathon reports in Cloud Firestore with real-time sync.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google (Firebase Auth)
              </button>
            </div>
          )}
        </section>

        {/* Language & Firebase Provisioning Card */}
        <section className="lg:col-span-6 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#18221C] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1B5E3A]" />
            Language & Provisioned Firebase Architecture
          </h2>

          <div className="flex items-center justify-between text-sm pb-3 border-b border-[#ECEFE8]">
            <div>
              <p className="font-medium text-[#18221C]">Interface & AI Response Language</p>
              <p className="text-xs text-[#5E6E63]">Applies to rain alerts, navigation, and Gemini AI guidance</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#ECEFE8] rounded-lg">
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  language === 'en' ? 'bg-white text-[#18221C]' : 'text-[#4E5D53]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('ta')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  language === 'ta' ? 'bg-white text-[#18221C]' : 'text-[#4E5D53]'
                }`}
              >
                தமிழ்
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#5E6E63]">Firebase Project ID</span>
              <span className="font-mono-num font-semibold text-[#18221C]">{FIREBASE_META.projectId}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5E6E63] shrink-0">Firestore Database</span>
              <span className="font-mono-num text-[#18221C] truncate" title={FIREBASE_META.firestoreDatabaseId}>
                {FIREBASE_META.firestoreDatabaseId}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5E6E63]">Cloud Firestore Connectivity</span>
              <span
                className={`font-semibold uppercase ${
                  fsStatus === 'connected'
                    ? 'text-[#15803D]'
                    : fsStatus === 'offline'
                    ? 'text-[#B91C1C]'
                    : 'text-[#B45309]'
                }`}
              >
                {fsStatus}
              </span>
            </div>
          </div>

          <div className="text-xs text-[#4E5D53] space-y-1 leading-relaxed">
            <p>• Hardened security rules are deployed in <code className="font-mono-num">firestore.rules</code> enforcing UID isolation for private farm records and verified-email authentication.</p>
            <p>• Server-side secrets (<code className="font-mono-num">GEMINI_API_KEY</code>, optional <code className="font-mono-num">DATA_GOV_IN_API_KEY</code>) stay strictly in Express backend routes—never exposed to the browser.</p>
          </div>
        </section>
      </div>

      {/* Visual Data Integration Pipeline */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-[#18221C]">
            Real-Time Agricultural Data Integration Pipeline
          </h2>
          <p className="text-xs text-[#5E6E63] mt-0.5">
            How Uzhavan Connect validates external data sources, enforces Firestore privacy, and generates bilingual Gemini AI guidance
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {PIPELINE_STEPS.map((step, idx) => (
            <React.Fragment key={step}>
              <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] px-3 py-2 text-xs font-medium text-[#18221C]">
                <span className="font-mono-num text-[#1B5E3A] mr-1.5">0{idx + 1}.</span>
                {step}
              </div>
              {idx < PIPELINE_STEPS.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-[#76857B] shrink-0" />
              )}
            </React.Fragment>
          ))}
        </div>
      </section>

      {/* Live Integration Status Table */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#18221C]">
              Live API Integration Status & Diagnostics
            </h2>
            <p className="text-xs text-[#5E6E63]">
              Last verified: <span className="font-mono-num">{formatTimestamp(checkedAt)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchStatus(true)}
            disabled={probing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin' : ''}`} />
            {probing ? 'Running Live Probes...' : 'Test Live Integrations'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7DF] bg-[#FAFBFA] text-[#5E6E63]">
                <th className="px-4 py-3 font-medium">API / Integration</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last Success</th>
                <th className="px-4 py-3 font-medium">Data Availability & Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFE8]">
              {integrations.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#18221C]">{item.name}</div>
                    <div className="text-[11px] text-[#5E6E63]">{item.category}</div>
                  </td>
                  <td className={`px-4 py-3 uppercase ${statusColor(item.status)}`}>
                    {item.status.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-[#4E5D53] whitespace-nowrap">
                    {item.lastSuccessfulRequest ? formatTimestamp(item.lastSuccessfulRequest) : 'Not run / Standby'}
                  </td>
                  <td className="px-4 py-3 text-[#4E5D53]">
                    <div>{item.dataAvailability}</div>
                    {item.errorMessage && (
                      <div className="text-[11px] text-[#B45309] mt-0.5">{item.errorMessage}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real-Time Firestore Collections Inspector */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#18221C] flex items-center gap-2">
            <Database className="h-4 w-4 text-[#1B5E3A]" />
            Cloud Firestore Collections Inspector ({Object.keys(collections).length} Provisioned Collections)
          </h2>
          <span className="text-xs text-[#5E6E63]">
            {isSignedIn
              ? 'Live real-time onSnapshot counts · Sample records isolated'
              : 'Sign in with Google to inspect your real-time Firestore collections'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Object.entries(collections).map(([colName, counts]) => (
            <div key={colName} className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-3">
              <p className="text-[11px] font-mono-num text-[#4E5D53] truncate" title={colName}>
                {colName}
              </p>
              <p className="mt-1 text-lg font-bold font-mono-num text-[#18221C]">{counts.total}</p>
              <p className="text-[10px] text-[#5E6E63] font-mono-num">
                {counts.live} live · {counts.sample} sample
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
