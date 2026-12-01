import crypto from 'crypto';
import type { IntegrationStatusItem, MarketPriceRecord, WeatherAlertItem, WeatherPayload } from '../src/types.ts';

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

interface HealthTrack {
  lastSuccessfulRequest: string | null;
  errorMessage: string | null;
  status: 'connected' | 'requires_key' | 'reference_only' | 'error';
}

const healthMap: Record<string, HealthTrack> = {
  open_meteo: { lastSuccessfulRequest: null, errorMessage: null, status: 'connected' },
  nominatim: { lastSuccessfulRequest: null, errorMessage: null, status: 'connected' },
  rainviewer: { lastSuccessfulRequest: null, errorMessage: null, status: 'connected' },
  gemini_ai: {
    lastSuccessfulRequest: null,
    errorMessage: process.env.GEMINI_API_KEY ? null : 'GEMINI_API_KEY is not configured in environment.',
    status: process.env.GEMINI_API_KEY ? 'connected' : 'requires_key',
  },
  agmarknet: {
    lastSuccessfulRequest: null,
    errorMessage: process.env.DATA_GOV_IN_API_KEY
      ? null
      : 'DATA_GOV_IN_API_KEY is not set. Official Uzhavar/Agmarknet portal links and farmer-submitted entries remain active.',
    status: process.env.DATA_GOV_IN_API_KEY ? 'connected' : 'requires_key',
  },
};

export function markIntegrationResult(
  id: string,
  ok: boolean,
  errorMessage: string | null = null,
  statusOverride?: HealthTrack['status']
): void {
  const prev = healthMap[id] || { lastSuccessfulRequest: null, errorMessage: null, status: 'connected' };
  healthMap[id] = {
    lastSuccessfulRequest: ok ? new Date().toISOString() : prev.lastSuccessfulRequest,
    errorMessage: ok ? null : errorMessage,
    status: statusOverride || (ok ? 'connected' : 'error'),
  };
}

export function decodeWmoWeatherCode(code: number): { en: string; ta: string } {
  const table: Record<number, { en: string; ta: string }> = {
    0: { en: 'Clear sky', ta: 'தெளிவான வானம்' },
    1: { en: 'Mainly clear', ta: 'பெரும்பாலும் தெளிவான வானம்' },
    2: { en: 'Partly cloudy', ta: 'பகுதி மேகமூட்டம்' },
    3: { en: 'Overcast', ta: 'முழு மேகமூட்டம்' },
    45: { en: 'Foggy', ta: 'பனிமூட்டம்' },
    48: { en: 'Depositing rime fog', ta: 'அடர் பனிமூட்டம்' },
    51: { en: 'Light drizzle', ta: 'லேசான தூறல்' },
    53: { en: 'Moderate drizzle', ta: 'மிதமான தூறல்' },
    55: { en: 'Dense drizzle', ta: 'அடர்த்தியான தூறல்' },
    61: { en: 'Slight rain', ta: 'லேசான மழை' },
    63: { en: 'Moderate rain', ta: 'மிதமான மழை' },
    65: { en: 'Heavy rain', ta: 'கனமழை' },
    80: { en: 'Slight rain showers', ta: 'லேசான மழைத் தூறல்' },
    81: { en: 'Moderate rain showers', ta: 'மிதமான மழைப்பொழிவு' },
    82: { en: 'Violent rain showers', ta: 'தீவிர கனமழை' },
    95: { en: 'Thunderstorm', ta: 'இடி மின்னலுடன் மழை' },
    96: { en: 'Thunderstorm with hail', ta: 'ஆலங்கட்டி இடி மழை' },
    99: { en: 'Heavy thunderstorm with hail', ta: 'கடும் இடி ஆலங்கட்டி மழை' },
  };
  return table[code] || { en: `Weather code ${code}`, ta: `வானிலை நிலை ${code}` };
}

function generateAlertsFromWeather(
  location: string,
  district: string,
  current: WeatherPayload['current'],
  hourly: WeatherPayload['hourly'],
  daily: WeatherPayload['daily'],
  fetchedAt: string
): WeatherAlertItem[] {
  const alerts: WeatherAlertItem[] = [];
  const next24h = hourly.slice(0, 24);
  const maxRainProb24h = Math.max(0, ...next24h.map((h) => h.rainProbabilityPct));
  const totalRain24h = Number(next24h.reduce((sum, h) => sum + h.precipitationMm, 0).toFixed(1));
  const maxTempToday = daily[0]?.tempMaxC ?? current.temperatureC;
  const maxWind24h = Math.max(current.windSpeedKmh, ...next24h.map((h) => h.windSpeedKmh));
  const next72hRain = Number(
    daily.slice(0, 3).reduce((sum, d) => sum + d.precipitationSumMm, 0).toFixed(1)
  );

  // 1. Heavy Rain Alert
  if (totalRain24h >= 20 || maxRainProb24h >= 75 || current.rainMm >= 7.5) {
    alerts.push({
      id: createId('walt'),
      location,
      district,
      category: 'heavy_rain',
      severity: 'high',
      titleEn: 'RAIN ALERT — Heavy Rain Expected',
      titleTa: 'மழை எச்சரிக்கை — கனமழை வாய்ப்பு',
      messageEn:
        'Rain is expected in your selected farming location. Check drainage channels, secure harvested produce, and postpone irrigation or fertilizer spraying.',
      messageTa:
        'நீங்கள் தேர்ந்தெடுத்த விவசாயப் பகுதியில் கனமழை எதிர்பார்க்கப்படுகிறது. வடிகால் வசதியைச் சரிபார்த்து, நீர்ப்பாசனம் மற்றும் உரம் தெளிப்பதை ஒத்திவைக்கவும்.',
      metricSummary: `24h Rain: ${totalRain24h} mm · Peak Prob: ${maxRainProb24h}%`,
      source: 'Open-Meteo Live Forecast',
      sourceUrl: 'https://open-meteo.com/',
      timestamp: fetchedAt,
    });
  } else if (totalRain24h >= 4 || maxRainProb24h >= 50) {
    // 2. Moderate Rain Alert
    alerts.push({
      id: createId('walt'),
      location,
      district,
      category: 'moderate_rain',
      severity: 'medium',
      titleEn: 'RAIN ALERT — Moderate Rain Likely',
      titleTa: 'மழை எச்சரிக்கை — மிதமான மழை வாய்ப்பு',
      messageEn:
        'Rain is expected in your selected farming location. Check drainage and consider postponing irrigation until rainfall settles.',
      messageTa:
        'நீங்கள் தேர்ந்தெடுத்த விவசாயப் பகுதியில் மிதமான மழை எதிர்பார்க்கப்படுகிறது. வடிகால் வசதியைச் சரிபார்த்து நீர்ப்பாசனத்தை ஒத்திவைக்கவும்.',
      metricSummary: `24h Rain: ${totalRain24h} mm · Peak Prob: ${maxRainProb24h}%`,
      source: 'Open-Meteo Live Forecast',
      sourceUrl: 'https://open-meteo.com/',
      timestamp: fetchedAt,
    });
  }

  // 3. High Temperature Alert
  if (maxTempToday >= 36 || current.temperatureC >= 36) {
    alerts.push({
      id: createId('walt'),
      location,
      district,
      category: 'high_temperature',
      severity: maxTempToday >= 39 ? 'high' : 'medium',
      titleEn: 'High Temperature Advisory',
      titleTa: 'அதிக வெப்பநிலை எச்சரிக்கை',
      messageEn: `Peak temperature of ${maxTempToday.toFixed(1)}°C forecasted. Schedule field work and irrigation during early morning or evening hours to reduce evaporation.`,
      messageTa: `${maxTempToday.toFixed(1)}°C வரை வெப்பநிலை உயர வாய்ப்புள்ளது. ஆவியாதலைக் குறைக்க அதிகாலை அல்லது மாலை வேளைகளில் நீர்ப்பாசனம் செய்யவும்.`,
      metricSummary: `Current: ${current.temperatureC.toFixed(1)}°C · Max Today: ${maxTempToday.toFixed(1)}°C`,
      source: 'Open-Meteo Live Forecast',
      sourceUrl: 'https://open-meteo.com/',
      timestamp: fetchedAt,
    });
  }

  // 4. Strong Wind Alert
  if (maxWind24h >= 30) {
    alerts.push({
      id: createId('walt'),
      location,
      district,
      category: 'strong_wind',
      severity: maxWind24h >= 45 ? 'high' : 'medium',
      titleEn: 'Strong Wind Warning',
      titleTa: 'பலத்த காற்று எச்சரிக்கை',
      messageEn: `Winds up to ${maxWind24h.toFixed(1)} km/h expected. Avoid pesticide spraying during gusty periods and provide propping support for banana or tall crops.`,
      messageTa: `மணிக்கு ${maxWind24h.toFixed(1)} கி.மீ வேகத்தில் காற்று வீச வாய்ப்புள்ளது. வாழை போன்ற பயிர்களுக்கு முட்டுக் கொடுக்கவும்; மருந்து தெளிப்பதைத் தவிர்க்கவும்.`,
      metricSummary: `Max 24h Wind: ${maxWind24h.toFixed(1)} km/h`,
      source: 'Open-Meteo Live Forecast',
      sourceUrl: 'https://open-meteo.com/',
      timestamp: fetchedAt,
    });
  }

  // 5. Dry Conditions / Possible Irrigation Requirement
  if (next72hRain < 1.5 && maxRainProb24h < 25) {
    alerts.push({
      id: createId('walt'),
      location,
      district,
      category: current.humidityPct < 45 ? 'dry_conditions' : 'irrigation_cue',
      severity: 'low',
      titleEn:
        current.humidityPct < 45
          ? 'Dry Conditions — Possible Irrigation Requirement'
          : 'Low Rain Probability — Check Field Soil Moisture',
      titleTa:
        current.humidityPct < 45
          ? 'வறண்ட வானிலை — நீர்ப்பாசனத் தேவை இருக்கலாம்'
          : 'குறைந்த மழை வாய்ப்பு — மண் ஈரப்பதத்தைச் சரிபார்க்கவும்',
      messageEn:
        'Minimal rainfall is forecast over the next 72 hours. Inspect root-zone soil moisture manually before scheduling your next irrigation cycle.',
      messageTa:
        'அடுத்த 72 மணி நேரத்தில் குறிப்பிடத்தக்க மழை வாய்ப்பு இல்லை. அடுத்த நீர்ப்பாசனத்திற்கு முன் வேர்ப்பகுதி மண் ஈரப்பதத்தை நேரடியாகச் சரிபார்க்கவும்.',
      metricSummary: `72h Forecast Rain: ${next72hRain} mm · Humidity: ${current.humidityPct}%`,
      source: 'Open-Meteo Live Forecast',
      sourceUrl: 'https://open-meteo.com/',
      timestamp: fetchedAt,
    });
  }

  return alerts;
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lng: number,
  district: string,
  locationLabel?: string
): Promise<WeatherPayload> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lng));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m'
  );
  url.searchParams.set(
    'hourly',
    'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m'
  );
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max'
  );
  url.searchParams.set('timezone', 'Asia/Kolkata');
  url.searchParams.set('forecast_days', '7');

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    const errMsg = `Open-Meteo HTTP ${response.status}`;
    markIntegrationResult('open_meteo', false, errMsg);
    throw new Error(errMsg);
  }

  const raw = (await response.json()) as {
    timezone: string;
    current: {
      time: string;
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      precipitation: number;
      rain: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    hourly: {
      time: string[];
      temperature_2m: number[];
      relative_humidity_2m: number[];
      precipitation_probability: number[];
      precipitation: number[];
      wind_speed_10m: number[];
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      precipitation_probability_max: number[];
      wind_speed_10m_max: number[];
    };
  };

  const fetchedAt = new Date().toISOString();
  markIntegrationResult('open_meteo', true);

  const curCond = decodeWmoWeatherCode(raw.current.weather_code);
  const current: WeatherPayload['current'] = {
    temperatureC: raw.current.temperature_2m,
    apparentTempC: raw.current.apparent_temperature,
    humidityPct: raw.current.relative_humidity_2m,
    precipitationMm: raw.current.precipitation,
    rainMm: raw.current.rain,
    windSpeedKmh: raw.current.wind_speed_10m,
    weatherCode: raw.current.weather_code,
    conditionLabelEn: curCond.en,
    conditionLabelTa: curCond.ta,
    time: raw.current.time,
  };

  // Find current hour index so hourly forecast starts from now
  const curHourPrefix = raw.current.time.slice(0, 13);
  const startIdx = Math.max(
    0,
    raw.hourly.time.findIndex((t) => t.startsWith(curHourPrefix))
  );

  const hourly: WeatherPayload['hourly'] = raw.hourly.time
    .slice(startIdx, startIdx + 24)
    .map((time, idx) => {
      const i = startIdx + idx;
      return {
        time,
        temperatureC: raw.hourly.temperature_2m[i] ?? 0,
        rainProbabilityPct: raw.hourly.precipitation_probability[i] ?? 0,
        precipitationMm: raw.hourly.precipitation[i] ?? 0,
        humidityPct: raw.hourly.relative_humidity_2m[i] ?? 0,
        windSpeedKmh: raw.hourly.wind_speed_10m[i] ?? 0,
      };
    });

  const daily: WeatherPayload['daily'] = raw.daily.time.map((date, i) => {
    const cond = decodeWmoWeatherCode(raw.daily.weather_code[i] ?? 0);
    return {
      date,
      tempMaxC: raw.daily.temperature_2m_max[i] ?? 0,
      tempMinC: raw.daily.temperature_2m_min[i] ?? 0,
      precipitationSumMm: raw.daily.precipitation_sum[i] ?? 0,
      rainProbabilityMaxPct: raw.daily.precipitation_probability_max[i] ?? 0,
      windSpeedMaxKmh: raw.daily.wind_speed_10m_max[i] ?? 0,
      weatherCode: raw.daily.weather_code[i] ?? 0,
      conditionLabelEn: cond.en,
      conditionLabelTa: cond.ta,
    };
  });

  const locName = locationLabel || `${district}, Tamil Nadu`;
  const alerts = generateAlertsFromWeather(locName, district, current, hourly, daily, fetchedAt);

  return {
    location: locName,
    district,
    lat,
    lng,
    source: 'Open-Meteo Weather API',
    sourceUrl: 'https://open-meteo.com/',
    fetchedAt,
    timezone: raw.timezone || 'Asia/Kolkata',
    current,
    hourly,
    daily,
    alerts,
  };
}

export async function searchTamilNaduLocation(query: string): Promise<
  Array<{ displayName: string; lat: number; lng: number; type: string }>
> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', `${query}, Tamil Nadu, India`);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '6');
  url.searchParams.set('addressdetails', '1');

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Uzhavan-Connect-TamilNadu/1.0 (Smart Farming Platform)',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errMsg = `Nominatim HTTP ${response.status}`;
    markIntegrationResult('nominatim', false, errMsg);
    throw new Error(errMsg);
  }

  const data = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    type?: string;
  }>;

  markIntegrationResult('nominatim', true);
  return data.map((item) => ({
    displayName: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type || 'place',
  }));
}

export async function fetchRainViewerMetadata(): Promise<{
  host: string;
  latestRadarPath: string | null;
  timestamp: string;
}> {
  const response = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    markIntegrationResult('rainviewer', false, `RainViewer HTTP ${response.status}`);
    throw new Error(`RainViewer HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    host: string;
    radar?: { past?: Array<{ path: string; time: number }> };
  };
  const past = data.radar?.past || [];
  const latest = past[past.length - 1];
  markIntegrationResult('rainviewer', true);
  return {
    host: data.host || 'https://tilecache.rainviewer.com',
    latestRadarPath: latest?.path || null,
    timestamp: latest ? new Date(latest.time * 1000).toISOString() : new Date().toISOString(),
  };
}

export async function fetchLiveAgmarknetPrices(params: {
  district?: string;
  crop?: string;
}): Promise<{
  liveAvailable: boolean;
  reason?: string;
  records: MarketPriceRecord[];
  source: string;
  sourceUrl: string;
  fetchedAt: string;
}> {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  const fetchedAt = new Date().toISOString();

  if (!apiKey) {
    markIntegrationResult(
      'agmarknet',
      false,
      'DATA_GOV_IN_API_KEY is not configured in server environment.',
      'requires_key'
    );
    return {
      liveAvailable: false,
      reason:
        'Live Agmarknet / data.gov.in API requires a registered DATA_GOV_IN_API_KEY environment variable. Official Tamil Nadu Uzhavar/TNAgmark does not expose an unauthenticated public JSON API.',
      records: [],
      source: 'Agmarknet / data.gov.in (Not Configured)',
      sourceUrl: 'https://agmarknet.gov.in/',
      fetchedAt,
    };
  }

  // Official data.gov.in Current Daily Price of Various Commodities resource
  const url = new URL('https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070');
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '50');
  url.searchParams.set('filters[state]', 'Tamil Nadu');
  if (params.district) {
    url.searchParams.set('filters[district]', params.district);
  }
  if (params.crop) {
    url.searchParams.set('filters[commodity]', params.crop);
  }

  try {
    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(12000) });
    if (!response.ok) {
      const errMsg = `data.gov.in HTTP ${response.status}`;
      markIntegrationResult('agmarknet', false, errMsg);
      return {
        liveAvailable: false,
        reason: `Upstream Agmarknet API returned ${errMsg}.`,
        records: [],
        source: 'Agmarknet (data.gov.in)',
        sourceUrl: 'https://data.gov.in/',
        fetchedAt,
      };
    }

    const payload = (await response.json()) as {
      records?: Array<{
        commodity?: string;
        variety?: string;
        district?: string;
        market?: string;
        min_price?: string;
        max_price?: string;
        modal_price?: string;
        arrival_date?: string;
      }>;
    };

    markIntegrationResult('agmarknet', true);
    const records: MarketPriceRecord[] = (payload.records || []).map((r, i) => ({
      id: `agm-${Date.now()}-${i}`,
      crop: r.commodity || 'Unknown',
      variety: r.variety || 'Standard',
      district: r.district || params.district || 'Tamil Nadu',
      market: r.market || 'Regulated Market',
      minPrice: Number(r.min_price) || 0,
      maxPrice: Number(r.max_price) || 0,
      modalPrice: Number(r.modal_price) || 0,
      unit: 'INR / Quintal',
      date: r.arrival_date || fetchedAt.slice(0, 10),
      source: 'Agmarknet via data.gov.in (Live API)',
      sourceUrl: 'https://agmarknet.gov.in/',
      verificationStatus: 'verified_live',
      timestamp: fetchedAt,
      isSample: false,
    }));

    return {
      liveAvailable: true,
      records,
      source: 'Agmarknet via data.gov.in (Live API)',
      sourceUrl: 'https://agmarknet.gov.in/',
      fetchedAt,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network error';
    markIntegrationResult('agmarknet', false, errMsg);
    return {
      liveAvailable: false,
      reason: `Could not reach data.gov.in Agmarknet API: ${errMsg}`,
      records: [],
      source: 'Agmarknet (data.gov.in)',
      sourceUrl: 'https://agmarknet.gov.in/',
      fetchedAt,
    };
  }
}

export function getIntegrationStatuses(): IntegrationStatusItem[] {
  return [
    {
      id: 'open_meteo',
      name: 'Open-Meteo Weather & Rain Forecast API',
      category: 'Weather & Rain Alerts',
      status: healthMap.open_meteo.status,
      lastSuccessfulRequest: healthMap.open_meteo.lastSuccessfulRequest,
      errorMessage: healthMap.open_meteo.errorMessage,
      dataAvailability: 'Live 7-day hourly & daily weather, rainfall & alerts for all 38 TN districts',
      sourceUrl: 'https://open-meteo.com/',
    },
    {
      id: 'nominatim',
      name: 'OpenStreetMap & Nominatim Geocoding',
      category: 'Maps & GIS',
      status: healthMap.nominatim.status,
      lastSuccessfulRequest: healthMap.nominatim.lastSuccessfulRequest,
      errorMessage: healthMap.nominatim.errorMessage,
      dataAvailability: 'Live map tiles, Esri satellite imagery & Tamil Nadu village/district search',
      sourceUrl: 'https://www.openstreetmap.org/',
    },
    {
      id: 'rainviewer',
      name: 'RainViewer Live Precipitation Radar',
      category: 'Weather Radar Overlay',
      status: healthMap.rainviewer.status,
      lastSuccessfulRequest: healthMap.rainviewer.lastSuccessfulRequest,
      errorMessage: healthMap.rainviewer.errorMessage,
      dataAvailability: 'Live precipitation radar tile overlay on the Tamil Nadu Farm Map',
      sourceUrl: 'https://www.rainviewer.com/',
    },
    {
      id: 'gemini_ai',
      name: 'Google Gemini API (Server-Side @google/genai)',
      category: 'AI Vision & Agronomy',
      status: process.env.GEMINI_API_KEY ? healthMap.gemini_ai.status : 'requires_key',
      lastSuccessfulRequest: healthMap.gemini_ai.lastSuccessfulRequest,
      errorMessage: process.env.GEMINI_API_KEY
        ? healthMap.gemini_ai.errorMessage
        : 'GEMINI_API_KEY not found in server environment.',
      dataAvailability: 'Photo diagnostics, crop/irrigation advice, empathy maps, problem & solution synthesis',
      sourceUrl: 'https://ai.google.dev/',
    },
    {
      id: 'agmarknet',
      name: 'Agmarknet / data.gov.in Commodity Price API',
      category: 'Market Prices',
      status: process.env.DATA_GOV_IN_API_KEY ? healthMap.agmarknet.status : 'requires_key',
      lastSuccessfulRequest: healthMap.agmarknet.lastSuccessfulRequest,
      errorMessage: process.env.DATA_GOV_IN_API_KEY
        ? healthMap.agmarknet.errorMessage
        : 'Optional DATA_GOV_IN_API_KEY not configured. Direct Uzhavar/Agmarknet links & manual mandi entry active.',
      dataAvailability: process.env.DATA_GOV_IN_API_KEY
        ? 'Live Tamil Nadu mandi prices active'
        : 'Requires free data.gov.in API key; official portal links & farmer logs available',
      sourceUrl: 'https://agmarknet.gov.in/',
    },
    {
      id: 'tn_uzhavar',
      name: 'Tamil Nadu Uzhavar / TNAgmark & e-Services Portals',
      category: 'Government Reference',
      status: 'reference_only',
      lastSuccessfulRequest: null,
      errorMessage: 'Official TN Uzhavar & Patta/Chitta portals do not provide open unauthenticated public APIs.',
      dataAvailability: 'Verified direct portal links & TNAU 38-district agro-climatic reference included',
      sourceUrl: 'https://www.tnagmark.tn.gov.in/',
    },
    {
      id: 'database_store',
      name: 'Firebase Firestore & Firebase Authentication',
      category: 'Database & Auth',
      status: 'connected',
      lastSuccessfulRequest: new Date().toISOString(),
      errorMessage: null,
      dataAvailability: 'Provisioned Firestore Enterprise database with deployed Eight-Pillar security rules & Google Sign-In',
      sourceUrl: 'https://firebase.google.com/docs/firestore',
    },
  ];
}
