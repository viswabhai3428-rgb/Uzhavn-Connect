import React, { useState } from 'react';
import { Sparkles, Sprout } from 'lucide-react';
import { getDistrictByName, TAMIL_NADU_DISTRICTS, TN_SOIL_TYPES } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveCropRecommendation } from '../lib/firestoreStore';
import type {
  CropRecommendationItem,
  LandSoilProfile,
  Language,
  SavedCropRecommendation,
  WeatherPayload,
} from '../types';

interface CropAdvisorViewProps {
  language: Language;
  selectedDistrict: string;
  weather: WeatherPayload | null;
  latestSoilProfile: LandSoilProfile | null;
  savedRecommendations: SavedCropRecommendation[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

const TN_SEASONS = [
  'Samba (August – January)',
  'Kuruvai (June – September)',
  'Thaladi (September – February)',
  'Navarai / Summer (January – May)',
  'Kar (May – August)',
  'Pishanam (September – February)',
];

export const CropAdvisorView: React.FC<CropAdvisorViewProps> = ({
  language,
  selectedDistrict,
  weather,
  latestSoilProfile,
  savedRecommendations,
  isSignedIn,
  onSignIn,
}) => {
  const [district, setDistrict] = useState(latestSoilProfile?.district || selectedDistrict);
  const [soilType, setSoilType] = useState(latestSoilProfile?.soilType || TN_SOIL_TYPES[0]);
  const [farmAreaAcres, setFarmAreaAcres] = useState(
    latestSoilProfile?.landAreaAcres ? String(latestSoilProfile.landAreaAcres) : '3.0'
  );
  const [waterAvailability, setWaterAvailability] = useState<string>(
    latestSoilProfile?.waterAvailability || 'moderate'
  );
  const [season, setSeason] = useState(TN_SEASONS[0]);
  const [preferences, setPreferences] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRec, setActiveRec] = useState<SavedCropRecommendation | null>(
    savedRecommendations[0] || null
  );

  const distInfo = getDistrictByName(district);
  const verifiedWeatherSummary = weather
    ? `${weather.current.temperatureC.toFixed(1)}°C, ${weather.current.humidityPct}% RH, 7-day forecast rain ${weather.daily
        .reduce((s, d) => s + d.precipitationSumMm, 0)
        .toFixed(1)} mm (Open-Meteo, ${formatTimestamp(weather.fetchedAt)})`
    : 'Live weather not loaded; using TNAU agro-climatic seasonal reference.';

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        district: string;
        recommendations: CropRecommendationItem[];
        disclaimer: string;
        source: string;
        timestamp: string;
      }>('/api/ai/crop-recommendations', {
        method: 'POST',
        body: JSON.stringify({
          district,
          soilType,
          farmAreaAcres: Number(farmAreaAcres || 2),
          waterAvailability,
          season,
          preferences,
          weatherSummary: verifiedWeatherSummary,
          language,
        }),
      });

      const baseRecord = {
        district: res.district,
        soilType,
        farmAreaAcres: Number(farmAreaAcres || 2),
        waterAvailability,
        season,
        preferences,
        verifiedWeatherContext: verifiedWeatherSummary,
        recommendations: res.recommendations,
        disclaimer: res.disclaimer,
        language,
        source: res.source,
        isSample: false,
      };

      if (isSignedIn) {
        const saved = await saveCropRecommendation(baseRecord);
        setActiveRec(saved);
      } else {
        setActiveRec({
          ...baseRecord,
          id: `local_${Date.now()}`,
          userId: 'guest',
          timestamp: res.timestamp,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate crop recommendations.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'ஸ்மார்ட் பயிர் பரிந்துரை' : 'Smart Crop Recommendations'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          Clearly separates verified regional & live weather inputs from AI-generated crop suitability guidance. No unsupported yield or profit guarantees.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form (4 cols) */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-4 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4 text-sm"
        >
          <h2 className="text-base font-semibold text-[#18221C]">Farm & Season Inputs</h2>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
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
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Soil Type</label>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Area (Acres)</label>
              <input
                type="number"
                step="0.1"
                value={farmAreaAcres}
                onChange={(e) => setFarmAreaAcres(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Water Supply</label>
              <select
                value={waterAvailability}
                onChange={(e) => setWaterAvailability(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2"
              >
                <option value="abundant">Abundant</option>
                <option value="moderate">Moderate</option>
                <option value="scarce">Scarce</option>
                <option value="rainfed_only">Rainfed Only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Tamil Nadu Season</label>
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
            >
              {TN_SEASONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Farmer Preferences (Optional)
            </label>
            <input
              type="text"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g., Short-duration pulses or drought-tolerant crops"
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          {/* Verified Input Context */}
          <div className="rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-3 text-xs space-y-1">
            <p className="font-semibold text-[#18221C]">Verified Context Supplied to AI</p>
            <p className="text-[#4E5D53]">Zone: {distInfo.agroClimaticZone}</p>
            <p className="text-[#4E5D53]">Weather: {verifiedWeatherSummary}</p>
          </div>

          {error && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating Recommendations...' : 'Generate Crop Recommendations'}
          </button>
        </form>

        {/* AI Recommendation Results (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {activeRec ? (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-5">
              <div className="border-b border-[#ECEFE8] pb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#5E6E63]">
                    AI-Generated Recommendations · {activeRec.district} · {activeRec.season} ·{' '}
                    <span className="font-mono-num">{formatTimestamp(activeRec.timestamp)}</span>
                  </p>
                  <h2 className="text-lg font-bold text-[#18221C] mt-0.5">
                    Recommended Crops for {activeRec.soilType} (~{activeRec.farmAreaAcres} ac)
                  </h2>
                </div>
                {isSignedIn ? (
                  <span className="text-xs font-medium text-[#1B5E3A]">Saved to Firestore</span>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="text-xs font-semibold text-[#1B5E3A] hover:underline cursor-pointer"
                  >
                    Sign in to save history
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#ECEFE8]">
                {activeRec.recommendations.map((rec, idx) => (
                  <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-[#18221C] flex items-center gap-1.5">
                        <Sprout className="h-4 w-4 text-[#1B5E3A]" />
                        {rec.cropName}
                      </h3>
                      <span className="text-xs text-[#5E6E63] font-mono-num">
                        Duration: {rec.expectedDuration} · Water: {rec.waterRequirements}
                      </span>
                    </div>
                    <p className="text-sm text-[#4E5D53] leading-relaxed">{rec.reason}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      <div>
                        <span className="font-semibold text-[#18221C]">Suitable Season: </span>
                        <span className="text-[#4E5D53]">{rec.suitableSeason}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#18221C]">Key Risks: </span>
                        <span className="text-[#92400E]">{rec.risks.join('; ')}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#76857B]">
                      Supporting Data Sources: {rec.supportingDataSources.join(' · ')}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-3 text-xs text-[#5E6E63]">
                <strong>Disclaimer:</strong> {activeRec.disclaimer}
              </div>
            </section>
          ) : (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
              Configure your Tamil Nadu district, soil type, water availability, and cropping season on the left to generate AI crop recommendations grounded in live Open-Meteo and TNAU zone context.
            </section>
          )}

          {savedRecommendations.length > 1 && (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[#18221C]">
                Previous Saved Recommendations ({savedRecommendations.length})
              </h3>
              <div className="divide-y divide-[#ECEFE8]">
                {savedRecommendations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveRec(item)}
                    className="w-full py-2 text-left text-xs flex items-center justify-between hover:text-[#1B5E3A] cursor-pointer"
                  >
                    <span>
                      <strong>{item.district}</strong> · {item.soilType} · {item.season}
                    </span>
                    <span className="font-mono-num text-[#5E6E63]">{formatTimestamp(item.timestamp)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
