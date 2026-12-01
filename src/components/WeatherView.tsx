import React from 'react';
import {
  AlertTriangle,
  CloudRain,
  Droplets,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { t } from '../data/i18n';
import { formatTimestamp } from '../lib/api';
import type { Language, WeatherAlertItem, WeatherPayload } from '../types';

interface WeatherViewProps {
  language: Language;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  weather: WeatherPayload | null;
  alertHistory: WeatherAlertItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export const WeatherView: React.FC<WeatherViewProps> = ({
  language,
  selectedDistrict,
  onSelectDistrict,
  weather,
  alertHistory,
  loading,
  error,
  onRefresh,
}) => {

  const hourlyChartData = (weather?.hourly || []).slice(0, 24).map((h) => ({
    hour: h.time.slice(11, 16),
    temp: h.temperatureC,
    rainProb: h.rainProbabilityPct,
    rainMm: h.precipitationMm,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'நேரடி வானிலை & மழை எச்சரிக்கை அமைப்பு' : 'Real-Time Weather & Rain Alert System'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {weather
              ? `${weather.location} · ${t('sourceLabel', language)}: ${weather.source} · ${t('updatedLabel', language)}: ${formatTimestamp(weather.fetchedAt)}`
              : error
              ? `${t('dataUnavailable', language)} (${error})`
              : 'Connecting to Open-Meteo Forecast API...'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedDistrict}
            onChange={(e) => onSelectDistrict(e.target.value)}
            className="rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
          >
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name} ({d.tamilName})
              </option>
            ))}
          </select>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {t('refreshWeather', language)}
          </button>
        </div>
      </div>

      {/* Active Deterministic Agricultural Alerts */}
      {weather && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#18221C]">
            {language === 'ta' ? 'செயலில் உள்ள வேளாண் வானிலை எச்சரிக்கைகள்' : 'Active Agricultural Weather Alerts'}
          </h2>
          {weather.alerts.length === 0 ? (
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-5 text-sm text-[#4E5D53]">
              No extreme weather alerts triggered from current Open-Meteo readings for {weather.location}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {weather.alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    alert.severity === 'high'
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
                      : alert.severity === 'medium'
                      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
                      : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      {alert.category.includes('rain') ? (
                        <CloudRain className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{language === 'ta' ? alert.titleTa : alert.titleEn}</span>
                    </div>
                    <span className="text-[11px] font-mono-num font-semibold uppercase">
                      {alert.severity}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed">
                    {language === 'ta' ? alert.messageTa : alert.messageEn}
                  </p>
                  <p className="text-xs opacity-80 font-mono-num">
                    {alert.metricSummary} · {formatTimestamp(alert.timestamp)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Current Metrics Summary Strip */}
      {weather && (
        <section className="rounded-xl border border-[#E4E7DF] bg-white grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 divide-x divide-[#E4E7DF]">
          <div className="p-4">
            <p className="text-xs text-[#5E6E63] flex items-center gap-1">
              <Thermometer className="h-3.5 w-3.5" /> Temp
            </p>
            <p className="mt-1.5 text-xl font-bold font-mono-num">{weather.current.temperatureC.toFixed(1)}°C</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#5E6E63]">Feels Like</p>
            <p className="mt-1.5 text-xl font-bold font-mono-num">{weather.current.apparentTempC.toFixed(1)}°C</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#5E6E63] flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5" /> Humidity
            </p>
            <p className="mt-1.5 text-xl font-bold font-mono-num">{weather.current.humidityPct}%</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#5E6E63] flex items-center gap-1">
              <CloudRain className="h-3.5 w-3.5" /> Current Rain
            </p>
            <p className="mt-1.5 text-xl font-bold font-mono-num">{weather.current.rainMm.toFixed(1)} mm</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#5E6E63] flex items-center gap-1">
              <Wind className="h-3.5 w-3.5" /> Wind
            </p>
            <p className="mt-1.5 text-xl font-bold font-mono-num">{weather.current.windSpeedKmh.toFixed(1)} km/h</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#5E6E63]">Condition</p>
            <p className="mt-1.5 text-sm font-semibold text-[#18221C]">
              {language === 'ta' ? weather.current.conditionLabelTa : weather.current.conditionLabelEn}
            </p>
          </div>
        </section>
      )}

      {/* Hourly Charts: Rain Probability & Temperature */}
      {weather && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Next 24-Hour Rain Probability (%) & Rainfall (mm)
            </h3>
            <p className="text-xs text-[#5E6E63] mt-0.5 mb-4">
              Source: Open-Meteo Hourly Forecast ({weather.timezone})
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEFE8" />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#5E6E63' }} interval={3} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E6E63' }} domain={[0, 100]} unit="%" />
                  <Tooltip />
                  <Bar dataKey="rainProb" name="Rain Probability (%)" fill="#1B5E3A" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Next 24-Hour Temperature Curve (°C)
            </h3>
            <p className="text-xs text-[#5E6E63] mt-0.5 mb-4">
              Source: Open-Meteo Hourly Forecast ({weather.timezone})
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEFE8" />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#5E6E63' }} interval={3} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E6E63' }} unit="°C" />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="temp"
                    name="Temperature (°C)"
                    stroke="#B45309"
                    fill="#FEF3C7"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* 7-Day Daily Forecast Table */}
      {weather && (
        <section className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7DF]">
            <h3 className="text-sm font-semibold text-[#18221C]">
              {language === 'ta' ? '7 நாள் வானிலை முன்னறிவிப்பு' : '7-Day Agricultural Forecast'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E4E7DF] bg-[#FAFBFA] text-xs text-[#5E6E63]">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Condition</th>
                  <th className="px-5 py-3 font-medium text-right">Min / Max (°C)</th>
                  <th className="px-5 py-3 font-medium text-right">Rain Prob</th>
                  <th className="px-5 py-3 font-medium text-right">Rain Total</th>
                  <th className="px-5 py-3 font-medium text-right">Max Wind</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE8]">
                {weather.daily.map((d) => (
                  <tr key={d.date} className="hover:bg-[#FAFBFA]">
                    <td className="px-5 py-3 font-mono-num font-medium text-[#18221C]">{d.date}</td>
                    <td className="px-5 py-3 text-[#4E5D53]">
                      {language === 'ta' ? d.conditionLabelTa : d.conditionLabelEn}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-[#18221C]">
                      {d.tempMinC.toFixed(1)}° / {d.tempMaxC.toFixed(1)}°
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num font-semibold text-[#1B5E3A]">
                      {d.rainProbabilityMaxPct}%
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-[#18221C]">
                      {d.precipitationSumMm.toFixed(1)} mm
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-[#4E5D53]">
                      {d.windSpeedMaxKmh.toFixed(1)} km/h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Weather Alert History (Persisted in DB) */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#18221C]">
            Weather Alert History ({alertHistory.length} logged)
          </h3>
          <span className="text-xs text-[#5E6E63]">Database collection: weather_alerts</span>
        </div>
        {alertHistory.length === 0 ? (
          <p className="text-xs text-[#5E6E63]">No historical alerts recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#ECEFE8]">
            {alertHistory.slice(0, 8).map((item) => (
              <div key={item.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
                <div>
                  <span className="font-semibold text-[#18221C]">
                    {language === 'ta' ? item.titleTa : item.titleEn}
                  </span>
                  <span className="text-[#5E6E63]"> · {item.location} · {item.metricSummary}</span>
                </div>
                <span className="font-mono-num text-[#5E6E63] shrink-0">
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
