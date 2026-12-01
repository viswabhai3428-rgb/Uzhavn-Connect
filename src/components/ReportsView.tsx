import React, { useState } from 'react';
import { Check, Copy, Download, FileText } from 'lucide-react';
import {
  buildNotebookLMSourceText,
  exportHackathonSixPagePDF,
  exportModuleReportPDF,
  type HackathonSnapshotData,
} from '../lib/pdfReport';
import { formatTimestamp } from '../lib/api';
import type { Language } from '../types';

interface ReportsViewProps {
  language: Language;
  snapshot: HackathonSnapshotData;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ language, snapshot }) => {
  const [activePage, setActivePage] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [copiedNotebook, setCopiedNotebook] = useState(false);

  const notebookSource = buildNotebookLMSourceText(snapshot);

  const handleCopyNotebook = async () => {
    try {
      await navigator.clipboard.writeText(notebookSource);
      setCopiedNotebook(true);
      setTimeout(() => setCopiedNotebook(false), 2500);
    } catch {
      // clipboard blocked in restricted iframe
    }
  };

  const quickModuleExports = [
    {
      title: 'Farm & Weather Report',
      description: 'Live Open-Meteo current metrics, active rain alerts, and saved farm boundaries.',
      onExport: () =>
        exportModuleReportPDF({
          title: 'Farm Location & Live Weather Report',
          location: snapshot.weather?.location || `${snapshot.district}, Tamil Nadu`,
          sources: ['Open-Meteo Weather API', 'Farmer Farm Map Locations'],
          sections: [
            {
              heading: 'Current Weather & Active Alerts',
              body: snapshot.weather
                ? `Temp: ${snapshot.weather.current.temperatureC}°C | Humidity: ${snapshot.weather.current.humidityPct}% | Wind: ${snapshot.weather.current.windSpeedKmh} km/h | Active Alerts: ${snapshot.weather.alerts.map((a) => a.titleEn).join('; ') || 'None'}`
                : 'Live weather data currently unavailable.',
            },
            {
              heading: 'Saved Farm Locations',
              body:
                snapshot.farmLocations.length > 0
                  ? snapshot.farmLocations
                      .map((f) => `- ${f.name} (${f.district}, approx ${f.areaAcres} ac)`)
                      .join('\n')
                  : 'No farm locations saved yet.',
            },
          ],
          limitations: 'Map-derived farm boundaries are approximate and do not represent official revenue FMB survey boundaries.',
        }),
    },
    {
      title: 'Market Price Comparison Report',
      description: 'Recorded Uzhavar/Agmarknet & farmer-logged mandi prices across districts.',
      onExport: () =>
        exportModuleReportPDF({
          title: 'Agricultural Market Price Report',
          location: `${snapshot.district}, Tamil Nadu`,
          sources: ['Official Uzhavar / Agmarknet Reference', 'Recorded Market Entries'],
          sections: [
            {
              heading: 'Recorded Market Quotes',
              body:
                snapshot.marketPrices.length > 0
                  ? snapshot.marketPrices
                      .slice(0, 12)
                      .map(
                        (m) =>
                          `- ${m.crop} (${m.variety}) at ${m.market}, ${m.district}: Min ₹${m.minPrice} / Modal ₹${m.modalPrice} / Max ₹${m.maxPrice} [${m.source}]`
                      )
                      .join('\n')
                  : 'No market price records stored.',
            },
          ],
          limitations: 'Future commodity prices are never guaranteed. Live Agmarknet feed requires DATA_GOV_IN_API_KEY.',
        }),
    },
    {
      title: 'Soil, Land & Crop Report',
      description: 'Farmer-entered land profiles, TNAU zone references, and saved AI crop recommendations.',
      onExport: () =>
        exportModuleReportPDF({
          title: 'Land, Soil & Crop Recommendation Report',
          location: `${snapshot.district}, Tamil Nadu`,
          sources: ['Farmer Land & Soil Profiles', 'TNAU Regional Reference', 'Google Gemini AI'],
          sections: [
            {
              heading: 'Saved Soil & Land Profiles',
              body:
                snapshot.soilProfiles.length > 0
                  ? snapshot.soilProfiles
                      .map((s) => `- ${s.farmLocationName} (${s.district}): ${s.soilType}, ${s.irrigationType}, ~${s.landAreaAcres} ac`)
                      .join('\n')
                  : 'No soil profiles entered yet.',
            },
            {
              heading: 'Saved AI Crop Recommendations',
              body:
                snapshot.savedRecommendations.length > 0
                  ? snapshot.savedRecommendations[0].recommendations
                      .map((r) => `- ${r.cropName} (${r.suitableSeason}, ${r.expectedDuration}): ${r.reason}`)
                      .join('\n')
                  : 'No crop recommendations generated yet.',
            },
          ],
          limitations: 'Does not verify land ownership, Patta/Chitta, or laboratory soil chemical values.',
        }),
    },
    {
      title: 'AI Photo Analysis & Community Problems Report',
      description: 'Gemini Vision diagnostic history and farmer community field reports.',
      onExport: () =>
        exportModuleReportPDF({
          title: 'AI Photo Diagnostics & Community Reports',
          location: `${snapshot.district}, Tamil Nadu`,
          sources: ['Google Gemini Vision (gemini-4-hydrogen)', 'Farmer Community Reports'],
          sections: [
            {
              heading: 'AI Photo Analyses',
              body:
                snapshot.photoAnalyses.length > 0
                  ? snapshot.photoAnalyses
                      .slice(0, 6)
                      .map((a) => `- [${a.category}] ${a.possibleCrop}: ${a.possibleDiseaseOrPest} (Confidence: ${a.confidenceLevel})`)
                      .join('\n')
                  : 'No photo analyses logged yet.',
            },
            {
              heading: 'Community Farmer Reports',
              body:
                snapshot.reports.length > 0
                  ? snapshot.reports
                      .slice(0, 8)
                      .map((r) => `- ${r.title} (${r.district}, ${r.crop}, ${r.date}): ${r.description}`)
                      .join('\n')
                  : 'No community reports submitted yet.',
            },
          ],
          limitations: 'Visual photo triage is not a definitive laboratory diagnosis; consult Tamil Nadu Agricultural Officers before chemical treatments.',
        }),
    },
  ];

  const latestMap = snapshot.empathyMaps[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'தானியங்கி அறிக்கைகள் & 6-பக்க ஹேக்கத்தான் அறிக்கை' : 'Automated Reports & 6-Page Hackathon Generator'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            Export real database records, live weather findings, architecture snippets, and a NotebookLM infographic document as multi-page PDF.
          </p>
        </div>

        <button
          onClick={() => exportHackathonSixPagePDF(snapshot)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Generate Hackathon Report (6-Page PDF)
        </button>
      </div>

      {/* Individual Module PDF Exports */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickModuleExports.map((item) => (
          <div
            key={item.title}
            className="rounded-xl border border-[#E4E7DF] bg-white p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <h2 className="text-sm font-semibold text-[#18221C] flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#1B5E3A]" />
                {item.title}
              </h2>
              <p className="mt-1 text-xs text-[#5E6E63] leading-relaxed">{item.description}</p>
            </div>
            <button
              onClick={item.onExport}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-[#F7F8F5] px-3 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#ECEFE8] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </button>
          </div>
        ))}
      </section>

      {/* Interactive 6-Page Hackathon Report Previewer */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7DF] bg-[#FAFBFA] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18221C]">
              Structured 6-Page Hackathon Report Preview
            </h2>
            <p className="text-xs text-[#5E6E63]">
              Populated dynamically from actual database records ({snapshot.interviews.length} interviews · {snapshot.reports.length} reports · {snapshot.problems.length} problems · {snapshot.solutions.length} solutions)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEFE8]">
            {([1, 2, 3, 4, 5, 6] as const).map((pg) => (
              <button
                key={pg}
                onClick={() => setActivePage(pg)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activePage === pg
                    ? 'bg-white text-[#18221C] shadow-xs'
                    : 'text-[#4E5D53] hover:text-[#18221C]'
                }`}
              >
                Page {pg}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 text-sm space-y-4">
          {activePage === 1 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#18221C]">Page 1: Empathy Mapping & Farmer Research</h3>
              <p className="text-xs text-[#5E6E63]">
                Target Users: Small & medium Tamil Nadu farmers, agricultural workers, students, extension officers · Interviews Recorded: {snapshot.interviews.length}
              </p>
              {latestMap ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {(['thinks', 'feels', 'says', 'does'] as const).map((quad) => (
                    <div key={quad} className="rounded-lg border border-[#E4E7DF] p-4 space-y-1.5">
                      <h4 className="font-bold text-[#1B5E3A] uppercase">{quad}</h4>
                      {latestMap[quad].map((pt, i) => (
                        <p key={i} className="text-[#18221C]">
                          • <span className="font-semibold">[{pt.evidenceType.replace('_', ' ')}]</span> {pt.text}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[#5E6E63]">
                  Record interviews and click "Generate Empathy Map" in the Empathy Map module to populate all four quadrants automatically.
                </p>
              )}
            </div>
          )}

          {activePage === 2 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#18221C]">Page 2: Problem Statement & Value Proposition</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-[#E4E7DF] p-4 space-y-2">
                  <h4 className="font-bold text-[#18221C]">Main Problem & Supporting Evidence</h4>
                  <p className="text-[#4E5D53] leading-relaxed">
                    {snapshot.problems[0]
                      ? `${snapshot.problems[0].title}: ${snapshot.problems[0].evidenceSummary} (Priority ${snapshot.problems[0].priorityScore}/100 across ${snapshot.problems[0].affectedRegions.join(', ')})`
                      : 'Tamil Nadu farmers face disconnected weather warnings, irrigation uncertainty, delayed crop disease triage, and fragmented market price discovery.'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7DF] p-4 space-y-2">
                  <h4 className="font-bold text-[#18221C]">Value Proposition</h4>
                  <p className="text-[#4E5D53] leading-relaxed">
                    Uzhavan Connect unifies live Open-Meteo rain alerts, Leaflet GIS farm mapping, transparent market comparison, Gemini Vision photo diagnostics, tractor/equipment rentals, seeds & agricultural produce marketplaces, and bilingual Tamil/English decision guidance under strict scientific honesty.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activePage === 3 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#18221C]">Page 3: Prompt Architecture & Data Integration</h3>
              <p className="text-xs text-[#4E5D53] leading-relaxed">
                External Sources (Open-Meteo, OSM Nominatim, RainViewer, Optional Agmarknet data.gov.in, Farmer Uploads) → Express API Integration Layer → Validation & Normalization → Timestamp & Source Tracking → 18-Collection Persistent Database → Server-Side Gemini AI (gemini-4-hydrogen) → Bilingual Dashboard & Reports.
              </p>
              <pre className="rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-4 text-xs font-mono-num overflow-x-auto text-[#18221C]">
{`// Sanitized Server-Side Gemini Integration (server/gemini.ts — Zero API Keys Exposed)
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const response = await ai.models.generateContent({
  model: "gemini-4-hydrogen",
  contents: { parts: [{ inlineData: { mimeType, data: base64Data } }, { text: prompt }] },
  config: {
    systemInstruction: "Honest Tamil Nadu agronomy assistant. Never claim soil NPK/pH from photos.",
    responseMimeType: "application/json",
    responseSchema: { type: Type.OBJECT, properties: { observations: { type: Type.ARRAY } } },
  },
});`}
              </pre>
            </div>
          )}

          {activePage === 4 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#18221C]">Page 4: Technical Implementation</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-[#E4E7DF] p-4 space-y-1.5">
                  <h4 className="font-bold text-[#18221C]">Stack Overview</h4>
                  <p className="text-[#4E5D53]">• Frontend: React 19, TypeScript, Tailwind CSS v4, Leaflet, Recharts, jsPDF</p>
                  <p className="text-[#4E5D53]">• Backend: Express + Vite middleware (server.ts) on Port 3000</p>
                  <p className="text-[#4E5D53]">• AI: Server-side @google/genai (gemini-4-hydrogen)</p>
                  <p className="text-[#4E5D53]">• Database: 18-collection persistent store + production firestore.rules</p>
                </div>
                <div className="rounded-lg border border-[#E4E7DF] p-4 space-y-1.5">
                  <h4 className="font-bold text-[#18221C]">Live Integration Status</h4>
                  {snapshot.integrations.map((intg) => (
                    <p key={intg.id} className="text-[#4E5D53]">
                      • <strong>{intg.name}:</strong> {intg.status} ({intg.lastSuccessfulRequest ? formatTimestamp(intg.lastSuccessfulRequest) : 'Standby'})
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePage === 5 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#18221C]">Page 5: Prototype & Outcomes</h3>
              <p className="text-xs text-[#4E5D53] leading-relaxed">
                All 15 modules are implemented and running live. Honest limitations are documented clearly: approximate spherical map area (not official revenue FMB), no unauthenticated TN Uzhavar/Patta scraping, Soil Health Card lab testing required for chemical soil metrics, and optional DATA_GOV_IN_API_KEY for live Agmarknet feed. No fabricated screenshots are inserted into the PDF.
              </p>
            </div>
          )}

          {activePage === 6 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-[#18221C]">
                  Page 6: NotebookLM Infographic Preparation Source Document
                </h3>
                <button
                  onClick={handleCopyNotebook}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#18221C] hover:bg-[#ECEFE8] cursor-pointer"
                >
                  {copiedNotebook ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedNotebook ? 'Copied for NotebookLM' : 'Copy Source Text'}
                </button>
              </div>
              <pre className="rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-4 text-xs font-mono-num whitespace-pre-wrap text-[#18221C] max-h-96 overflow-y-auto">
                {notebookSource}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
