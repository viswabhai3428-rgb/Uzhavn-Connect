import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  analyzeFarmPhoto,
  analyzeMarketComparisonAI,
  generateCropRecommendations,
  generateEmpathyMapAI,
  generateFarmingCalendarAI,
  generateIrrigationAdvice,
  generateSolutionsAI,
  identifyProblemsAI,
  synthesizeCommunityReportsAI,
} from './server/gemini.ts';
import {
  fetchLiveAgmarknetPrices,
  fetchOpenMeteoWeather,
  fetchRainViewerMetadata,
  getIntegrationStatuses,
  searchTamilNaduLocation,
} from './server/integrations.ts';
import { getDistrictByName } from './src/data/tamilNadu.ts';
import type { Language } from './src/types.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json({ limit: '12mb' }));

// Health check endpoint for Cloud Run readiness/liveness probes
app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'uzhavan-connect', timestamp: new Date().toISOString() });
});

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

// ---------------- LIVE WEATHER & RAIN ALERTS (OPEN-METEO) ----------------
app.get('/api/weather', async (req, res) => {
  try {
    const district = String(req.query.district || 'Villupuram');
    const distInfo = getDistrictByName(district);
    const lat = req.query.lat ? Number(req.query.lat) : distInfo.lat;
    const lng = req.query.lng ? Number(req.query.lng) : distInfo.lng;
    const locationLabel = req.query.location ? String(req.query.location) : `${distInfo.name}, Tamil Nadu`;

    const weather = await fetchOpenMeteoWeather(lat, lng, distInfo.name, locationLabel);
    res.json(weather);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch live weather from Open-Meteo.',
      fallbackMessage: 'Data currently unavailable from the connected source.',
    });
  }
});

// ---------------- GEOCODING & RADAR ----------------
app.get('/api/geocode', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ results: [] });
    return;
  }
  try {
    const results = await searchTamilNaduLocation(q);
    res.json({ results, source: 'OpenStreetMap Nominatim', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Location search unavailable.',
      results: [],
    });
  }
});

app.get('/api/radar', async (_req, res) => {
  try {
    const data = await fetchRainViewerMetadata();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Radar metadata unavailable.' });
  }
});

// ---------------- LIVE MARKET FEED PROXY (AGMARKNET / DATA.GOV.IN) ----------------
app.get('/api/markets/live', async (req, res) => {
  const district = req.query.district ? String(req.query.district) : undefined;
  const crop = req.query.crop ? String(req.query.crop) : undefined;

  const liveResult = await fetchLiveAgmarknetPrices({ district, crop });
  res.json({
    liveApiAvailable: liveResult.liveAvailable,
    liveApiMessage: liveResult.reason || null,
    liveRecords: liveResult.records,
    fetchedAt: liveResult.fetchedAt,
    source: liveResult.liveAvailable
      ? liveResult.source
      : 'Official Portal Reference + Farmer-Logged Prices (Firestore)',
  });
});

app.post('/api/markets/ai-compare', async (req, res) => {
  try {
    const { crop, district, records, language } = req.body || {};
    if (!Array.isArray(records) || records.length === 0) {
      res.status(400).json({ error: 'At least one market price record is needed for comparison.' });
      return;
    }
    const analysis = await analyzeMarketComparisonAI({
      crop: String(crop || 'Selected Crop'),
      district: String(district || 'Tamil Nadu'),
      records,
      language: language === 'ta' ? 'ta' : 'en',
    });
    res.json({
      analysis,
      source: 'Gemini AI Analysis over Available Market Records',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'AI market comparison failed.' });
  }
});

// ---------------- STATELESS SERVER-SIDE GEMINI AI ENDPOINTS ----------------
app.post('/api/ai/photo-analysis', async (req, res) => {
  try {
    const { imageDataUrl, fileName, category, district, notes, language, isSampleImage } = req.body || {};
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      res.status(400).json({ error: 'An image upload is required for AI analysis.' });
      return;
    }
    const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Please upload PNG, JPEG, or WebP.' });
      return;
    }

    const aiResult = await analyzeFarmPhoto({
      base64Data: match[2],
      mimeType: match[1],
      category: String(category || 'crop_leaf'),
      district: String(district || 'Villupuram'),
      notes: notes ? String(notes) : undefined,
      language: language === 'ta' ? 'ta' : 'en',
    });

    res.json({
      analysis: {
        category: category || 'crop_leaf',
        district: String(district || 'Villupuram'),
        language: (language === 'ta' ? 'ta' : 'en') as Language,
        fileName: String(fileName || 'uploaded-photo.jpg'),
        ...aiResult,
        source: 'Google Gemini Vision (gemini-4-hydrogen)',
        timestamp: new Date().toISOString(),
        isSample: Boolean(isSampleImage),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'AI photo analysis failed.' });
  }
});

app.post('/api/ai/crop-recommendations', async (req, res) => {
  try {
    const { district, soilType, farmAreaAcres, waterAvailability, season, preferences, weatherSummary, language } =
      req.body || {};
    const distInfo = getDistrictByName(String(district || 'Villupuram'));
    const aiResult = await generateCropRecommendations({
      district: distInfo.name,
      agroClimaticZone: distInfo.agroClimaticZone,
      soilType: String(soilType || 'Red Loamy Soil'),
      farmAreaAcres: Number(farmAreaAcres || 2),
      waterAvailability: String(waterAvailability || 'moderate'),
      season: String(season || 'Samba (August – January)'),
      weatherSummary: String(weatherSummary || 'Current weather unavailable; rely on regional season profile.'),
      preferences: String(preferences || ''),
      language: language === 'ta' ? 'ta' : 'en',
    });

    res.json({
      district: distInfo.name,
      recommendations: aiResult.recommendations,
      disclaimer: aiResult.disclaimer,
      source: 'Google Gemini AI (Agronomy Recommendation — Not a Yield Guarantee)',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Crop recommendation failed.' });
  }
});

app.post('/api/irrigation-advice', async (req, res) => {
  try {
    const { crop, growthStage, soilType, district, lat, lng, farmerObservedMoisture, language } = req.body || {};
    const distInfo = getDistrictByName(String(district || 'Villupuram'));
    const weather = await fetchOpenMeteoWeather(
      typeof lat === 'number' ? lat : distInfo.lat,
      typeof lng === 'number' ? lng : distInfo.lng,
      distInfo.name
    );

    const next24h = weather.hourly.slice(0, 24);
    const next24hRainMm = Number(next24h.reduce((s, h) => s + h.precipitationMm, 0).toFixed(1));
    const next24hRainProbMax = Math.max(0, ...next24h.map((h) => h.rainProbabilityPct));
    const next72hRainMm = Number(
      weather.daily.slice(0, 3).reduce((s, d) => s + d.precipitationSumMm, 0).toFixed(1)
    );

    const weatherSummary = `Current temp ${weather.current.temperatureC}°C, humidity ${weather.current.humidityPct}%, wind ${weather.current.windSpeedKmh} km/h. Next 24h expected rainfall: ${next24hRainMm} mm (max probability ${next24hRainProbMax}%). Next 72h expected rainfall: ${next72hRainMm} mm. Source: Open-Meteo (${weather.fetchedAt}).`;

    const ai = await generateIrrigationAdvice({
      crop: String(crop || 'Paddy'),
      growthStage: String(growthStage || 'Vegetative'),
      soilType: String(soilType || 'Red Loamy Soil'),
      district: distInfo.name,
      farmerObservedMoisture: String(farmerObservedMoisture || ''),
      weatherSummary,
      language: language === 'ta' ? 'ta' : 'en',
    });

    res.json({
      advice: {
        ...ai,
        verifiedWeatherUsed: {
          next24hRainMm,
          next24hRainProbMax,
          next72hRainMm,
          currentTempC: weather.current.temperatureC,
          humidityPct: weather.current.humidityPct,
          source: weather.source,
          fetchedAt: weather.fetchedAt,
        },
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Irrigation advice failed.' });
  }
});

app.post('/api/ai/farming-calendar', async (req, res) => {
  try {
    const { crop, district, sowingDate, weatherSummary, language } = req.body || {};
    if (!crop || !sowingDate) {
      res.status(400).json({ error: 'Crop and sowing date are required.' });
      return;
    }
    const ai = await generateFarmingCalendarAI({
      crop: String(crop),
      district: String(district || 'Villupuram'),
      sowingDate: String(sowingDate),
      weatherSummary: String(weatherSummary || 'Live weather unavailable'),
      language: language === 'ta' ? 'ta' : 'en',
    });

    const baseDate = new Date(String(sowingDate));
    const tasks = ai.tasks
      .sort((a, b) => a.dayOffset - b.dayOffset)
      .map((task, idx) => {
        const d = new Date(baseDate.getTime() + task.dayOffset * 86400000);
        return {
          id: createId(`tsk${idx}`),
          dayOffset: task.dayOffset,
          dueDate: Number.isNaN(d.getTime()) ? String(sowingDate) : d.toISOString().slice(0, 10),
          stage: task.stage,
          title: task.title,
          description: task.description,
          weatherNote: task.weatherNote,
          completed: false,
        };
      });

    res.json({
      tasks,
      source: 'Google Gemini AI + Live Weather Context',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Calendar generation failed.' });
  }
});

app.post('/api/ai/community-insights', async (req, res) => {
  try {
    const { reports, language } = req.body || {};
    if (!Array.isArray(reports) || reports.length === 0) {
      res.status(400).json({ error: 'No farmer reports exist in Firestore yet. Submit a report first.' });
      return;
    }
    const insights = await synthesizeCommunityReportsAI({
      reports: reports.slice(0, 30),
      language: language === 'ta' ? 'ta' : 'en',
    });
    res.json({
      insights,
      recordCountAnalyzed: reports.length,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Community insight generation failed.' });
  }
});

app.post('/api/ai/empathy-map', async (req, res) => {
  try {
    const { interviews, title, language } = req.body || {};
    if (!Array.isArray(interviews) || interviews.length === 0) {
      res.status(400).json({ error: 'Add at least one farmer interview before generating an Empathy Map.' });
      return;
    }
    const lang: Language = language === 'ta' ? 'ta' : 'en';
    const ai = await generateEmpathyMapAI({
      interviews: interviews.slice(0, 30),
      language: lang,
    });
    res.json({
      empathyMap: {
        title: String(title || `Tamil Nadu Farmer Empathy Map (${interviews.length} Interviews)`),
        interviewCount: interviews.length,
        interviewIds: interviews.map((i: { id?: string }) => String(i.id || '')).filter(Boolean),
        ...ai,
        language: lang,
        source: `Gemini AI Empathy Synthesis (${interviews.length} Recorded Interviews)`,
        isSample: interviews.every((i: { isSample?: boolean }) => Boolean(i.isSample)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Empathy map generation failed.' });
  }
});

app.post('/api/ai/problems-analyze', async (req, res) => {
  try {
    const { interviews, reports, weatherSummary, marketCount, language } = req.body || {};
    const safeInterviews = Array.isArray(interviews) ? interviews.slice(0, 30) : [];
    const safeReports = Array.isArray(reports) ? reports.slice(0, 30) : [];

    if (safeInterviews.length === 0 && safeReports.length === 0) {
      res.status(400).json({
        error: 'Collect at least one farmer interview or community problem report before running Problem Intelligence.',
      });
      return;
    }

    const ai = await identifyProblemsAI({
      interviews: safeInterviews,
      reports: safeReports,
      weatherSummary: String(weatherSummary || 'Open-Meteo weather tracking active'),
      marketCount: Number(marketCount || 0),
      language: language === 'ta' ? 'ta' : 'en',
    });

    const allSample = [...safeInterviews, ...safeReports].every((item: { isSample?: boolean }) =>
      Boolean(item.isSample)
    );

    const problems = ai.problems
      .map((p) => {
        const freqNorm = Math.min(10, Math.max(1, p.frequencyCount * 2));
        const priorityScore = Number(
          (p.severityScore * 3 + p.urgencyScore * 2.5 + p.feasibilityScore * 2 + freqNorm * 2.5).toFixed(1)
        );
        return {
          ...p,
          priorityScore,
          source: `Evidence Analysis (${safeInterviews.length} Interviews + ${safeReports.length} Reports)`,
          isSample: allSample,
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore);

    res.json({ problems });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Problem analysis failed.' });
  }
});

app.post('/api/ai/solutions-generate', async (req, res) => {
  try {
    const { problemId, problemTitle, evidenceSummary, affectedRegions, affectedCrops, rootCauses, language } =
      req.body || {};
    if (!problemTitle) {
      res.status(400).json({ error: 'A problem title is required to generate solutions.' });
      return;
    }
    const lang: Language = language === 'ta' ? 'ta' : 'en';
    const ai = await generateSolutionsAI({
      problemTitle: String(problemTitle),
      evidenceSummary: String(evidenceSummary || 'Reported by Tamil Nadu farmers'),
      affectedRegions: Array.isArray(affectedRegions) ? affectedRegions : ['Tamil Nadu'],
      affectedCrops: Array.isArray(affectedCrops) ? affectedCrops : ['Paddy'],
      rootCauses: Array.isArray(rootCauses) ? rootCauses : ['Information & weather timing gap'],
      language: lang,
    });

    res.json({
      solution: {
        problemId: String(problemId || 'custom'),
        problemTitle: String(problemTitle),
        ...ai,
        language: lang,
        source: 'Google Gemini AI (3-Tier Solution Blueprint)',
        isSample: false,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Solution generation failed.' });
  }
});

// ---------------- SYSTEM INTEGRATION STATUS ----------------
app.get('/api/integrations/status', async (req, res) => {
  if (req.query.probe === 'true') {
    try {
      await fetchOpenMeteoWeather(11.9401, 79.4861, 'Villupuram');
    } catch {
      // recorded in healthMap
    }
    try {
      await fetchRainViewerMetadata();
    } catch {
      // recorded in healthMap
    }
  }
  res.json({
    integrations: getIntegrationStatuses(),
    checkedAt: new Date().toISOString(),
  });
});

// ---------------- START SERVER (STATIC DIST IN PROD / VITE IN DEV) ----------------
async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isDev = process.env.NODE_ENV === 'development';
  const hasBuiltDist = fs.existsSync(distIndex);

  if (!isDev && hasBuiltDist) {
    app.use(express.static(distDir, { maxAge: '1h', index: 'index.html' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    const mode = !isDev && hasBuiltDist ? 'production (static dist)' : 'development (vite middleware)';
    console.log(`Uzhavan Connect server listening on http://${HOST}:${PORT} [${mode}]`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down HTTP server gracefully...`);
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal error starting Uzhavan Connect server:', err);
  process.exit(1);
});
