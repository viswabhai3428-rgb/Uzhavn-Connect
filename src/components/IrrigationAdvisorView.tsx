import React, { useState } from 'react';
import { CloudRain, Droplets, Info, Sparkles } from 'lucide-react';
import { COMMON_TN_CROPS, TAMIL_NADU_DISTRICTS, TN_SOIL_TYPES } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { auth } from '../lib/firebase';
import { saveRecommendationRecord } from '../services/firestoreService';
import type { FarmLocationRecord, IrrigationAdviceResult, Language } from '../types';

interface IrrigationAdvisorViewProps {
  language: Language;
  selectedDistrict: string;
  activeFarm: FarmLocationRecord | null;
}

const GROWTH_STAGES = [
  'Land Preparation / Nursery',
  'Sowing / Transplanting',
  'Vegetative / Tillering',
  'Flowering / Panicle Initiation',
  'Grain Filling / Pod Development',
  'Maturity / Pre-Harvest',
];

export const IrrigationAdvisorView: React.FC<IrrigationAdvisorViewProps> = ({
  language,
  selectedDistrict,
  activeFarm,
}) => {
  const [crop, setCrop] = useState('Paddy');
  const [growthStage, setGrowthStage] = useState(GROWTH_STAGES[2]);
  const [soilType, setSoilType] = useState(TN_SOIL_TYPES[0]);
  const [district, setDistrict] = useState(activeFarm?.district || selectedDistrict);
  const [farmerObservedMoisture, setFarmerObservedMoisture] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<IrrigationAdviceResult | null>(null);

  const handleGetAdvice = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ advice: IrrigationAdviceResult }>('/api/irrigation-advice', {
        method: 'POST',
        body: JSON.stringify({
          crop,
          growthStage,
          soilType,
          district,
          lat: activeFarm?.lat,
          lng: activeFarm?.lng,
          farmerObservedMoisture,
          language,
        }),
      });
      setAdvice(res.advice);
      const uid = auth.currentUser?.uid;
      if (uid) {
        void saveRecommendationRecord(uid, {
          farmId: activeFarm?.id || `district_${district.toLowerCase().replace(/\s+/g, '_')}`,
          recommendationType: 'irrigation',
          district,
          soilType,
          title: `${crop} Irrigation: ${res.advice.recommendation}`,
          description: `${res.advice.reason} ${res.advice.rainForecastConsideration}`,
          supportingData: `24h rain ${res.advice.verifiedWeatherUsed.next24hRainMm}mm (${res.advice.verifiedWeatherUsed.next24hRainProbMax}%), 72h rain ${res.advice.verifiedWeatherUsed.next72hRainMm}mm`,
          dataSources: ['Open-Meteo Hourly & Daily Forecast', 'Google Gemini AI'],
          disclaimer: res.advice.sensorDisclaimer,
          language,
          source: 'Open-Meteo + Gemini Irrigation Advisor',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate irrigation advice.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'ஸ்மார்ட் நீர்ப்பாசன ஆலோசகர்' : 'Smart Irrigation Advisor'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          Combines live Open-Meteo 24h & 72h rain forecasts with crop growth stage and soil type to advise whether to irrigate or conserve water.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleGetAdvice}
          className="lg:col-span-5 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4 text-sm"
        >
          <h2 className="text-base font-semibold text-[#18221C]">Field Irrigation Inputs</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Crop</label>
              <select
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {COMMON_TN_CROPS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Crop Growth Stage</label>
            <select
              value={growthStage}
              onChange={(e) => setGrowthStage(e.target.value)}
              className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
            >
              {GROWTH_STAGES.map((st) => (
                <option key={st} value={st}>{st}</option>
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

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Farmer-Observed Soil Moisture (Optional — Manual Check)
            </label>
            <select
              value={farmerObservedMoisture}
              onChange={(e) => setFarmerObservedMoisture(e.target.value)}
              className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
            >
              <option value="">Not inspected yet</option>
              <option value="Dry and dusty / cracked surface">Dry / dusty / cracked surface</option>
              <option value="Slightly moist below 2 inches">Slightly moist below 2 inches</option>
              <option value="Wet / standing water in furrows">Wet / standing water present</option>
            </select>
          </div>

          <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-3 text-xs text-[#5E6E63] flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#1B5E3A]" />
            <span>
              No IoT soil moisture sensor is connected. Recommendations rely on live Open-Meteo rainfall forecasts and your manual field observation.
            </span>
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
            {loading ? 'Checking Live Rain Forecast & Advising...' : 'Get Irrigation Recommendation'}
          </button>
        </form>

        <div className="lg:col-span-7">
          {advice ? (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFE8] pb-4">
                <div>
                  <p className="text-xs text-[#5E6E63]">
                    AI Irrigation Decision · {district} · {crop} ({growthStage})
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-[#18221C] flex items-center gap-2">
                    <Droplets className="h-5 w-5 text-[#1B5E3A]" />
                    {advice.recommendation}
                  </h2>
                </div>
                <span className="text-xs font-mono-num font-semibold text-[#4E5D53] uppercase">
                  Urgency: {advice.urgency}
                </span>
              </div>

              {/* Verified Open-Meteo Forecast Metrics Used */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-4 text-xs">
                <div>
                  <p className="text-[#5E6E63]">Next 24h Rain</p>
                  <p className="mt-0.5 font-mono-num font-bold text-[#18221C]">
                    {advice.verifiedWeatherUsed.next24hRainMm} mm
                  </p>
                </div>
                <div>
                  <p className="text-[#5E6E63]">24h Rain Prob</p>
                  <p className="mt-0.5 font-mono-num font-bold text-[#1B5E3A]">
                    {advice.verifiedWeatherUsed.next24hRainProbMax}%
                  </p>
                </div>
                <div>
                  <p className="text-[#5E6E63]">Next 72h Rain</p>
                  <p className="mt-0.5 font-mono-num font-bold text-[#18221C]">
                    {advice.verifiedWeatherUsed.next72hRainMm} mm
                  </p>
                </div>
                <div>
                  <p className="text-[#5E6E63]">Temp / Humidity</p>
                  <p className="mt-0.5 font-mono-num font-bold text-[#18221C]">
                    {advice.verifiedWeatherUsed.currentTempC.toFixed(1)}°C / {advice.verifiedWeatherUsed.humidityPct}%
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63]">Agronomic Reasoning</h3>
                  <p className="mt-1 text-[#18221C] leading-relaxed">{advice.reason}</p>
                </div>
                <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-sm text-[#14532D] flex items-start gap-2.5">
                  <CloudRain className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold">Rain Forecast Consideration</p>
                    <p className="mt-0.5 text-xs leading-relaxed">{advice.rainForecastConsideration}</p>
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63] mb-1">Water-Saving Suggestions</h3>
                  <ul className="list-disc pl-4 space-y-1 text-[#4E5D53]">
                    {advice.waterSavingSuggestions.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-[11px] text-[#78350F] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
                {advice.sensorDisclaimer} · Weather Source: {advice.verifiedWeatherUsed.source} ({formatTimestamp(advice.verifiedWeatherUsed.fetchedAt)})
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
              Select your crop, growth stage, soil type, and district to fetch the live Open-Meteo 24h–72h rainfall forecast and compute an irrigation recommendation.
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
