import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CloudRain,
  Compass,
  Droplets,
  FileText,
  MapPin,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import { getDistrictByName } from '../data/tamilNadu';
import { t } from '../data/i18n';
import { formatTimestamp } from '../lib/api';
import { formatCoords } from '../lib/geo';
import type {
  FarmerReportRecord,
  FarmerUser,
  FarmLocationRecord,
  Language,
  MarketPriceRecord,
  NavModuleId,
  PhotoAnalysisResult,
  WeatherPayload,
} from '../types';

interface DashboardViewProps {
  language: Language;
  user: FarmerUser | null;
  selectedDistrict: string;
  activeFarm: FarmLocationRecord | null;
  weather: WeatherPayload | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: () => void;
  recentAnalyses: PhotoAnalysisResult[];
  recentReports: FarmerReportRecord[];
  marketPrices: MarketPriceRecord[];
  onNavigate: (module: NavModuleId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  language,
  user,
  selectedDistrict,
  activeFarm,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  recentAnalyses,
  recentReports,
  marketPrices,
  onNavigate,
}) => {
  const districtInfo = getDistrictByName(selectedDistrict);
  const rainAlert = weather?.alerts.find(
    (a) => a.category === 'heavy_rain' || a.category === 'moderate_rain'
  );
  const topAlert = rainAlert || weather?.alerts[0];

  const visibleMarketPrices = marketPrices.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Editorial Farm Hero Banner with Measured Scrim */}
      <section className="relative overflow-hidden rounded-xl border border-[#DCE1D7] bg-[#182B20] min-h-[220px] flex items-end">
        <img
          src="/src/assets/images/tn_farm_banner_1795067880958.jpg"
          alt="Tamil Nadu irrigated paddy fields at sunrise"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E1E15]/95 via-[#0E1E15]/60 to-[#0E1E15]/25" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#D6E8DC] tracking-wide">
              {language === 'ta'
                ? `${districtInfo.tamilName} மாவட்டம் · ${districtInfo.agroClimaticZone}`
                : `${districtInfo.name} District · ${districtInfo.agroClimaticZone}`}
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {user
                ? language === 'ta'
                  ? `வணக்கம், ${user.name}`
                  : `Welcome back, ${user.name}`
                : language === 'ta'
                ? 'உழவன் கனெக்ட்'
                : 'Uzhavan Connect'}
            </h1>
            <p className="mt-2 text-sm text-[#E5EFE8] max-w-xl leading-relaxed">
              {t('tagline', language)}{' '}
              {activeFarm
                ? `${language === 'ta' ? 'தேர்ந்தெடுக்கப்பட்ட பண்ணை:' : 'Active farm:'} ${activeFarm.name} (${formatCoords(activeFarm.lat, activeFarm.lng)})${activeFarm.areaAcres > 0 ? ` · ~${activeFarm.areaAcres} ac` : ''}`
                : language === 'ta'
                ? 'வரைபடத்தில் உங்கள் பண்ணை இடத்தைக் குறித்து சேமிக்கவும்.'
                : 'Pin and save your exact farm plot on the Tamil Nadu Map for parcel-level weather tracking.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('map')}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#153D26] hover:bg-[#F0F4F1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              {language === 'ta' ? 'பண்ணை வரைபடம்' : 'Open Farm Map'}
            </button>
            <button
              onClick={onRefreshWeather}
              disabled={weatherLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-[#153D26]/80 px-4 py-2.5 text-sm font-medium text-white hover:bg-[#153D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${weatherLoading ? 'animate-spin' : ''}`} />
              {t('refreshWeather', language)}
            </button>
          </div>
        </div>
      </section>

      {/* Prominent Rain / Weather Alert Banner (Driven Strictly by Live Open-Meteo API) */}
      {topAlert && (
        <section
          className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
            topAlert.severity === 'high'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
              : topAlert.severity === 'medium'
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
              : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
          }`}
        >
          <div className="flex items-start gap-3.5">
            {topAlert.category === 'heavy_rain' || topAlert.category === 'moderate_rain' ? (
              <CloudRain className="h-5 w-5 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold">
                <span>{language === 'ta' ? topAlert.titleTa : topAlert.titleEn}</span>
                <span className="font-normal opacity-75">·</span>
                <span className="font-mono-num text-xs font-medium">{topAlert.metricSummary}</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed">
                {language === 'ta' ? topAlert.messageTa : topAlert.messageEn}
              </p>
              <p className="mt-1.5 text-xs opacity-75">
                {t('sourceLabel', language)}: {topAlert.source} · {t('updatedLabel', language)}:{' '}
                <span className="font-mono-num">{formatTimestamp(topAlert.timestamp)}</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('irrigation')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-current/25 bg-white/80 px-3.5 py-2 text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {language === 'ta' ? 'நீர்ப்பாசன ஆலோசனை' : 'Check Irrigation Advisor'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* 4-Column Live Weather KPI Strip */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white">
        <div className="px-5 py-4 border-b border-[#E4E7DF] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#18221C]">
              {language === 'ta' ? 'நேரடி வானிலை நிலை' : 'Live Field Weather Conditions'}
            </h2>
            <p className="text-xs text-[#5E6E63] mt-0.5">
              {weather
                ? `${weather.location} · ${t('sourceLabel', language)}: ${weather.source} · ${t('updatedLabel', language)}: ${formatTimestamp(weather.fetchedAt)}`
                : weatherError
                ? `${t('dataUnavailable', language)} (${weatherError})`
                : 'Fetching live Open-Meteo forecast...'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('weather')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
          >
            {language === 'ta' ? '7 நாள் முன்னறிவிப்பு' : 'Full 7-Day Forecast'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {weather ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E4E7DF]">
            <div className="p-5">
              <div className="flex items-center gap-2 text-xs text-[#5E6E63]">
                <Thermometer className="h-4 w-4 text-[#1B5E3A]" />
                <span>{language === 'ta' ? 'வெப்பநிலை' : 'Temperature'}</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-num text-[#18221C]">
                {weather.current.temperatureC.toFixed(1)}°C
              </p>
              <p className="mt-1 text-xs text-[#5E6E63]">
                {language === 'ta' ? weather.current.conditionLabelTa : weather.current.conditionLabelEn}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-2 text-xs text-[#5E6E63]">
                <CloudRain className="h-4 w-4 text-[#1B5E3A]" />
                <span>{language === 'ta' ? '24 மணி நேர மழை வாய்ப்பு' : '24h Rain Probability'}</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-num text-[#18221C]">
                {Math.max(0, ...weather.hourly.slice(0, 24).map((h) => h.rainProbabilityPct))}%
              </p>
              <p className="mt-1 text-xs text-[#5E6E63] font-mono-num">
                {weather.hourly
                  .slice(0, 24)
                  .reduce((s, h) => s + h.precipitationMm, 0)
                  .toFixed(1)}{' '}
                mm {language === 'ta' ? 'எதிர்பார்ப்பு' : 'expected (24h)'}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-2 text-xs text-[#5E6E63]">
                <Droplets className="h-4 w-4 text-[#1B5E3A]" />
                <span>{language === 'ta' ? 'காற்று ஈரப்பதம்' : 'Relative Humidity'}</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-num text-[#18221C]">
                {weather.current.humidityPct}%
              </p>
              <p className="mt-1 text-xs text-[#5E6E63]">
                {language === 'ta' ? 'உணரப்படும் வெப்பம்' : 'Feels like'}{' '}
                <span className="font-mono-num">{weather.current.apparentTempC.toFixed(1)}°C</span>
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-2 text-xs text-[#5E6E63]">
                <Wind className="h-4 w-4 text-[#1B5E3A]" />
                <span>{language === 'ta' ? 'காற்று வேகம்' : 'Wind Speed'}</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-num text-[#18221C]">
                {weather.current.windSpeedKmh.toFixed(1)} <span className="text-sm font-medium">km/h</span>
              </p>
              <p className="mt-1 text-xs text-[#5E6E63]">
                {language === 'ta' ? 'இன்றைய அதிகபட்சம்' : 'Today max'}:{' '}
                <span className="font-mono-num">{weather.daily[0]?.windSpeedMaxKmh.toFixed(1)} km/h</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="p-6 text-sm text-[#5E6E63]">
            {weatherLoading
              ? language === 'ta'
                ? 'Open-Meteo நேரடி வானிலை தரவு பெறப்படுகிறது...'
                : 'Loading live weather data from Open-Meteo...'
              : t('dataUnavailable', language)}
          </div>
        )}
      </section>

      {/* Two-Column Operational Intelligence Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Regional Agronomy & Selected Farm Summary */}
        <section className="rounded-xl border border-[#E4E7DF] bg-white flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#18221C]">
                {language === 'ta' ? 'இன்றைய வேளாண் & நிலத் தகவல்' : "Today's Regional & Farm Overview"}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                TNAU Agro-Climatic Reference · {districtInfo.name} ({districtInfo.tamilName})
              </p>
            </div>
            <button
              onClick={() => onNavigate('land')}
              className="text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              {language === 'ta' ? 'நிலம் & மண்' : 'Land & Soil'}
            </button>
          </div>
          <div className="p-5 space-y-4 flex-1 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-[#5E6E63]">
                  {language === 'ta' ? 'வேளாண்-காலநிலை மண்டலம்' : 'Agro-Climatic Zone'}
                </p>
                <p className="mt-1 font-medium text-[#18221C]">{districtInfo.agroClimaticZone}</p>
              </div>
              <div>
                <p className="text-xs text-[#5E6E63]">
                  {language === 'ta' ? 'சராசரி ஆண்டு மழை (குறிப்பு)' : 'Annual Rainfall Reference'}
                </p>
                <p className="mt-1 font-mono-num font-medium text-[#18221C]">
                  {districtInfo.annualRainfallRefMm}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#ECEFE8]">
              <p className="text-xs text-[#5E6E63]">
                {language === 'ta' ? 'மாவட்ட முக்கிய பயிர்கள்' : 'Major Regional Crops'}
              </p>
              <p className="mt-1 text-[#18221C]">{districtInfo.majorCrops.join(' · ')}</p>
            </div>

            <div className="pt-3 border-t border-[#ECEFE8]">
              <p className="text-xs text-[#5E6E63]">
                {language === 'ta' ? 'பிராந்திய மண் குறிப்பு' : 'Regional Soil Reference (Non-Parcel)'}
              </p>
              <p className="mt-1 text-[#4E5D53]">{districtInfo.regionalSoilReference}</p>
            </div>

            <div className="pt-3 border-t border-[#ECEFE8] flex flex-wrap gap-3">
              <button
                onClick={() => onNavigate('crops')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5" />
                {language === 'ta' ? 'பயிர் பரிந்துரை' : 'Crop Advisor'}
              </button>
              <button
                onClick={() => onNavigate('photo-ai')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#ECEFE8] transition-colors whitespace-nowrap cursor-pointer"
              >
                {language === 'ta' ? 'AI புகைப்பட ஆய்வு' : 'Analyze Crop / Soil Photo'}
              </button>
              <button
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#ECEFE8] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                {t('generateHackathonReport', language)}
              </button>
            </div>
          </div>
        </section>

        {/* Market Price Summary */}
        <section className="rounded-xl border border-[#E4E7DF] bg-white flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#18221C]">
                {language === 'ta' ? 'உழவர் / சந்தை விலை சுருக்கம்' : 'Market Price Summary'}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                {language === 'ta'
                  ? 'பதிவு செய்யப்பட்ட அல்லது இணைக்கப்பட்ட சந்தை விலைகள்'
                  : 'Recorded farmer mandi quotes & connected market feeds'}
              </p>
            </div>
            <button
              onClick={() => onNavigate('markets')}
              className="text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              {language === 'ta' ? 'சந்தை ஒப்பீடு' : 'Compare Markets'}
            </button>
          </div>
          <div className="p-5 flex-1">
            {visibleMarketPrices.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E7DF] text-xs text-[#5E6E63]">
                      <th className="pb-2 font-medium">Crop / Market</th>
                      <th className="pb-2 font-medium text-right">Modal (₹)</th>
                      <th className="pb-2 font-medium text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2EC]">
                    {visibleMarketPrices.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[#18221C]">{m.crop}</div>
                          <div className="text-xs text-[#5E6E63]">
                            {m.market} · {m.district}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono-num font-semibold text-[#18221C] whitespace-nowrap">
                          ₹{m.modalPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-xs text-[#5E6E63]">
                          {m.isSample ? 'Sample Demo' : m.verificationStatus === 'verified_live' ? 'Live API' : 'Farmer Entry'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-6 text-sm text-[#5E6E63] space-y-2">
                <p className="font-medium text-[#18221C]">{t('dataUnavailable', language)}</p>
                <p className="text-xs leading-relaxed">
                  {language === 'ta'
                    ? 'நேரடி Agmarknet API விசை அமைக்கப்படவில்லை. உழவர் சந்தை விலையை நீங்களே பதிவு செய்யலாம் அல்லது அதிகாரப்பூர்வ TNAgmark தளத்தைப் பார்க்கலாம்.'
                    : 'No live Agmarknet records or farmer-logged quotes exist yet. Open Market Prices to access official Tamil Nadu Uzhavar/TNAgmark portals or log today’s local mandi price.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Two-Column: Recent AI Photo Analyses + Community Farmer Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="rounded-xl border border-[#E4E7DF] bg-white">
          <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18221C]">
              {language === 'ta' ? 'சமீபத்திய AI புகைப்பட ஆய்வுகள்' : 'Recent AI Photo Analyses'}
            </h2>
            <button
              onClick={() => onNavigate('photo-ai')}
              className="text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              {language === 'ta' ? 'புதிய ஆய்வு' : 'New Analysis'}
            </button>
          </div>
          <div className="p-5">
            {recentAnalyses.length > 0 ? (
              <div className="divide-y divide-[#ECEFE8]">
                {recentAnalyses.slice(0, 3).map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                    <img
                      src={item.imageDataUrl}
                      alt={item.possibleCrop}
                      className="h-12 w-12 rounded-lg object-cover border border-[#E4E7DF] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#18221C] truncate">
                        {item.possibleDiseaseOrPest}
                      </p>
                      <p className="text-xs text-[#5E6E63] mt-0.5">
                        {item.possibleCrop} · {item.district} ·{' '}
                        <span className="font-mono-num">{formatTimestamp(item.timestamp)}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#5E6E63]">
                {language === 'ta'
                  ? 'இதுவரை புகைப்பட ஆய்வுகள் பதிவு செய்யப்படவில்லை.'
                  : 'No crop or soil photo analyses recorded yet. Upload a leaf or soil photo in AI Photo Analysis.'}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#E4E7DF] bg-white">
          <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18221C]">
              {language === 'ta' ? 'சமீபத்திய விவசாயிகள் புகார்கள்' : 'Recent Farmer Community Reports'}
            </h2>
            <button
              onClick={() => onNavigate('community')}
              className="text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              {language === 'ta' ? 'புகார் பதிவு' : 'Report Problem'}
            </button>
          </div>
          <div className="p-5">
            {recentReports.length > 0 ? (
              <div className="divide-y divide-[#ECEFE8]">
                {recentReports.slice(0, 3).map((rep) => (
                  <div key={rep.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-[#18221C]">{rep.title}</p>
                    <p className="text-xs text-[#5E6E63] mt-0.5">
                      {rep.district}
                      {rep.village ? `, ${rep.village}` : ''} · {rep.crop} · {rep.date}
                      {rep.isSample ? ' · Sample Demo Data' : ''}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#5E6E63]">
                {language === 'ta'
                  ? 'இதுவரை விவசாயிகள் புகார்கள் எதுவும் பதிவு செய்யப்படவில்லை.'
                  : 'No community farming problems reported yet. Submit field issues in Farmer Community.'}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
