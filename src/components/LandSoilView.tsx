import React, { useState } from 'react';
import { ExternalLink, Save } from 'lucide-react';
import {
  COMMON_TN_CROPS,
  getDistrictByName,
  IRRIGATION_TYPES,
  TAMIL_NADU_DISTRICTS,
  TN_OFFICIAL_PORTALS,
  TN_SOIL_TYPES,
} from '../data/tamilNadu';
import { t } from '../data/i18n';
import { formatTimestamp } from '../lib/api';
import { saveSoilProfile } from '../lib/firestoreStore';
import type { FarmLocationRecord, LandSoilProfile, Language, WeatherPayload } from '../types';

interface LandSoilViewProps {
  language: Language;
  selectedDistrict: string;
  activeFarm: FarmLocationRecord | null;
  weather: WeatherPayload | null;
  profiles: LandSoilProfile[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const LandSoilView: React.FC<LandSoilViewProps> = ({
  language,
  selectedDistrict,
  activeFarm,
  weather,
  profiles,
  isSignedIn,
  onSignIn,
}) => {
  const [district, setDistrict] = useState(activeFarm?.district || selectedDistrict);
  const distInfo = getDistrictByName(district);

  const [taluk, setTaluk] = useState(activeFarm?.taluk || distInfo.majorTaluks[0] || '');
  const [village, setVillage] = useState(activeFarm?.village || '');
  const [farmLocationName, setFarmLocationName] = useState(activeFarm?.name || '');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [landAreaAcres, setLandAreaAcres] = useState(
    activeFarm?.areaAcres ? String(activeFarm.areaAcres) : '2.5'
  );
  const [soilType, setSoilType] = useState(TN_SOIL_TYPES[0]);
  const [irrigationType, setIrrigationType] = useState(IRRIGATION_TYPES[0]);
  const [waterAvailability, setWaterAvailability] =
    useState<LandSoilProfile['waterAvailability']>('moderate');
  const [previousCrop, setPreviousCrop] = useState('Groundnut');
  const [currentCrop, setCurrentCrop] = useState('Paddy');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setSavedNotice('Please sign in with Google to save your farm land & soil profile to Firestore.');
      return;
    }
    setSaving(true);
    setSavedNotice(null);
    try {
      await saveSoilProfile({
        district,
        taluk,
        village,
        farmLocationName: farmLocationName || `${village || district} Farm`,
        surveyNumber,
        landAreaAcres: Number(landAreaAcres || 0),
        soilType,
        irrigationType,
        waterAvailability,
        previousCrop,
        currentCrop,
        notes,
      });
      setSavedNotice('Land & soil profile saved privately to Firebase Firestore.');
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const landPortals = TN_OFFICIAL_PORTALS.filter((p) =>
    ['Land Records', 'GIS & Land Use', 'Soil Testing', 'Agronomy Reference'].includes(p.category)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'நிலம் & மண் அறிவியல் தகவல்' : 'Land & Soil Intelligence'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          {language === 'ta'
            ? 'மாவட்ட வேளாண்-காலநிலை குறிப்பு, உங்கள் நில விவரம் மற்றும் அதிகாரப்பூர்வ தமிழ்நாடு அரசு இணையதளங்கள்.'
            : 'Combine TNAU regional agro-climatic context with your manual land & soil records and official Tamil Nadu GIS/Soil Health services.'}
        </p>
      </div>

      {/* Mandatory Official Land & Soil Honesty Notice */}
      <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#78350F] space-y-1">
        <p className="font-semibold">
          {t('officialLandUnavailable', language)}
        </p>
        <p className="leading-relaxed">
          Uzhavan Connect does not access private Tamil Nadu revenue records, verify land ownership, or fabricate Patta, Chitta, FMB survey boundaries, groundwater readings, or chemical NPK/pH values. Always verify legal records on{' '}
          <a href="https://eservices.tn.gov.in/" target="_blank" rel="noopener noreferrer" className="underline font-semibold">
            eservices.tn.gov.in
          </a>{' '}
          and obtain laboratory soil nutrient testing via the official Soil Health Card portal.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Farmer Land & Soil Input Form (7 cols) */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-[#18221C]">
              Enter / Update Farm Land & Soil Details
            </h2>
            <p className="text-xs text-[#5E6E63] mt-0.5">
              Stored privately in your farm soil_information collection for crop & irrigation advisors.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
              <select
                value={district}
                onChange={(e) => {
                  const val = e.target.value;
                  setDistrict(val);
                  const d = getDistrictByName(val);
                  setTaluk(d.majorTaluks[0] || '');
                }}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.tamilName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Taluk</label>
              <select
                value={taluk}
                onChange={(e) => setTaluk(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {distInfo.majorTaluks.map((tk) => (
                  <option key={tk} value={tk}>{tk}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Village</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Enter village name"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Farm Location Label</label>
              <input
                type="text"
                value={farmLocationName}
                onChange={(e) => setFarmLocationName(e.target.value)}
                placeholder="e.g., East Borewell Plot"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Survey Number (Optional — Not Verified)
              </label>
              <input
                type="text"
                value={surveyNumber}
                onChange={(e) => setSurveyNumber(e.target.value)}
                placeholder="Optional personal reference"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Approximate Land Area (Acres)
              </label>
              <input
                type="number"
                step="0.01"
                value={landAreaAcres}
                onChange={(e) => setLandAreaAcres(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Soil Type (If Known)</label>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {TN_SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Irrigation Type</label>
              <select
                value={irrigationType}
                onChange={(e) => setIrrigationType(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {IRRIGATION_TYPES.map((ir) => (
                  <option key={ir} value={ir}>{ir}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Water Availability</label>
              <select
                value={waterAvailability}
                onChange={(e) =>
                  setWaterAvailability(e.target.value as LandSoilProfile['waterAvailability'])
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="abundant">Abundant (Year-round source)</option>
                <option value="moderate">Moderate (Seasonal borewell / canal)</option>
                <option value="scarce">Scarce (Limited water)</option>
                <option value="rainfed_only">Rainfed Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Previous Crop</label>
              <select
                value={previousCrop}
                onChange={(e) => setPreviousCrop(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="">None / Fallow</option>
                {COMMON_TN_CROPS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Current Crop</label>
              <select
                value={currentCrop}
                onChange={(e) => setCurrentCrop(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="">Planning next sowing</option>
                {COMMON_TN_CROPS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Field Observations / Soil Lab Card Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Drainage slows on eastern corner after heavy rain; lab test pending"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {savedNotice && (
            <div className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span>{savedNotice}</span>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Land & Soil Profile'}
          </button>
        </form>

        {/* Right: Regional TNAU Context + Official TN Portals (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3 text-sm">
            <h2 className="text-base font-semibold text-[#18221C]">
              Regional Reference: {distInfo.name} ({distInfo.tamilName})
            </h2>
            <p className="text-xs text-[#5E6E63]">
              Source: Tamil Nadu Agricultural University (TNAU) Public Agro-Climatic Classification
            </p>
            <div className="space-y-2.5 pt-2 border-t border-[#ECEFE8]">
              <div>
                <p className="text-xs text-[#5E6E63]">Agro-Climatic Zone</p>
                <p className="font-medium text-[#18221C]">{distInfo.agroClimaticZone}</p>
              </div>
              <div>
                <p className="text-xs text-[#5E6E63]">Typical Regional Soil Group</p>
                <p className="text-[#4E5D53]">{distInfo.regionalSoilReference}</p>
              </div>
              <div>
                <p className="text-xs text-[#5E6E63]">Annual Rainfall Reference & Live Forecast</p>
                <p className="text-[#18221C] font-mono-num">
                  Ref: {distInfo.annualRainfallRefMm}
                  {weather
                    ? ` · Live 7-Day Rain: ${weather.daily
                        .reduce((s, d) => s + d.precipitationSumMm, 0)
                        .toFixed(1)} mm`
                    : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5E6E63]">Well-Adapted Regional Crops</p>
                <p className="text-[#18221C]">{distInfo.majorCrops.join(' · ')}</p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Official Tamil Nadu Land, GIS & Soil Services
            </h3>
            <div className="divide-y divide-[#ECEFE8]">
              {landPortals.map((portal) => (
                <div key={portal.url} className="py-2.5 first:pt-0 last:pb-0">
                  <a
                    href={portal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5E3A] hover:underline"
                  >
                    {portal.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <p className="text-[11px] text-[#5E6E63] mt-0.5 leading-relaxed">
                    {portal.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Saved Land & Soil Records */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#18221C]">
          Saved Land & Soil Profiles ({profiles.length})
        </h3>
        {profiles.length === 0 ? (
          <p className="text-xs text-[#5E6E63]">
            No land profiles saved yet. Fill out the form above to link your farm’s soil and water details.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {profiles.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#18221C]">{p.farmLocationName}</span>
                  <span className="font-mono-num text-[#5E6E63]">~{p.landAreaAcres} ac</span>
                </div>
                <p className="text-[#4E5D53]">
                  {p.district} · {p.taluk || 'Taluk N/A'} · {p.village || 'Village N/A'}
                </p>
                <p className="text-[#18221C]">
                  <strong>Soil:</strong> {p.soilType} · <strong>Irrigation:</strong> {p.irrigationType} ({p.waterAvailability})
                </p>
                <p className="text-[#4E5D53]">
                  <strong>Current Crop:</strong> {p.currentCrop || 'Unassigned'} · <strong>Previous:</strong> {p.previousCrop || 'None'}
                </p>
                <p className="text-[11px] text-[#76857B]">
                  {p.source} · {formatTimestamp(p.timestamp)}
                  {p.isSample ? ' · Sample Demo Data' : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
