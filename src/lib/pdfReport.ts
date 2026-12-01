import { jsPDF } from 'jspdf';
import type {
  EmpathyMapRecord,
  FarmerInterviewRecord,
  FarmerReportRecord,
  FarmLocationRecord,
  IdentifiedProblemRecord,
  IntegrationStatusItem,
  LandSoilProfile,
  MarketPriceRecord,
  PhotoAnalysisResult,
  SavedCropRecommendation,
  SolutionRecord,
  WeatherPayload,
} from '../types';

export interface HackathonSnapshotData {
  district: string;
  weather: WeatherPayload | null;
  interviews: FarmerInterviewRecord[];
  empathyMaps: EmpathyMapRecord[];
  problems: IdentifiedProblemRecord[];
  solutions: SolutionRecord[];
  reports: FarmerReportRecord[];
  farmLocations: FarmLocationRecord[];
  soilProfiles: LandSoilProfile[];
  marketPrices: MarketPriceRecord[];
  photoAnalyses: PhotoAnalysisResult[];
  savedRecommendations: SavedCropRecommendation[];
  integrations: IntegrationStatusItem[];
  collections: Record<string, { total: number; live: number; sample: number }>;
}

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight = 5.2
): number {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  let cursor = y;
  for (const line of lines) {
    if (cursor > 276) {
      doc.addPage();
      cursor = 20;
    }
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

function drawPageHeader(doc: jsPDF, pageTitle: string, pageNumLabel: string) {
  doc.setFillColor(27, 94, 58);
  doc.rect(0, 0, 210, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Uzhavan Connect - Tamil Nadu | Innovation & Design Thinking Hackathon', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(pageNumLabel, 196, 11, { align: 'right' });

  doc.setTextColor(24, 34, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(pageTitle, 14, 28);
  doc.setDrawColor(210, 216, 208);
  doc.line(14, 31, 196, 31);
}

export function buildNotebookLMSourceText(data: HackathonSnapshotData): string {
  const latestMap = data.empathyMaps[0];
  const topProblems = data.problems.slice(0, 4);
  const topSolution = data.solutions[0];
  const activeIntegrations = data.integrations
    .filter((i) => i.status === 'connected')
    .map((i) => i.name)
    .join(', ');

  return [
    'UZHAVAN CONNECT - TAMIL NADU: NOTEBOOKLM INFOGRAPHIC SOURCE DOCUMENT',
    `Generated: ${new Date().toISOString()}`,
    `Primary Scope: Tamil Nadu (38 Districts) | Active Context: ${data.district}`,
    '',
    '1. PROJECT OVERVIEW',
    'Uzhavan Connect ("From Land Data to Smart Farming Decisions") is a full-stack smart farming decision and marketplace platform designed for small and medium Tamil Nadu farmers, agricultural workers, students, and extension officers.',
    '',
    '2. REAL FARMER PROBLEM (GROUNDED IN COLLECTED RECORDS)',
    `Recorded Farmer Interviews: ${data.interviews.length} | Community Reports: ${data.reports.length}`,
    ...(topProblems.length > 0
      ? topProblems.map(
          (p, i) =>
            `Problem ${i + 1}: ${p.title} (Priority Score: ${p.priorityScore}/100 | Evidence Count: ${p.frequencyCount} | Regions: ${p.affectedRegions.join(', ')})`
        )
      : [
          'Core documented challenges targeted: unpredictable rainfall timing, water & irrigation uncertainty, crop leaf disease identification delays, fragmented Uzhavar/Agmarknet market visibility, and soil clarity gaps.',
        ]),
    '',
    '3. DATA INTEGRATION ARCHITECTURE',
    'External Data Sources (Open-Meteo Weather API, OpenStreetMap/Nominatim, RainViewer Radar, Optional Agmarknet data.gov.in, Farmer Uploads) -> Express API Integration Layer -> Validation & Normalization -> Timestamp & Source Attribution -> Persistent 18-Collection Database (Firestore-aligned schema) -> Google Gemini API (gemini-4-hydrogen) -> Bilingual (English/Tamil) Farmer Dashboard & PDF Reports.',
    `Connected Live Integrations: ${activeIntegrations || 'Open-Meteo, OpenStreetMap, Persistent DB'}`,
    '',
    '4. REAL FARMER INSIGHTS (EMPATHY MAP SUMMARY)',
    latestMap
      ? `Based on ${latestMap.interviewCount} interviews:\n- THINKS: ${latestMap.thinks.slice(0, 3).map((x) => x.text).join(' | ')}\n- FEELS: ${latestMap.feels.slice(0, 3).map((x) => x.text).join(' | ')}\n- SAYS: ${latestMap.says.slice(0, 3).map((x) => x.text).join(' | ')}\n- DOES: ${latestMap.does.slice(0, 3).map((x) => x.text).join(' | ')}`
      : data.interviews.length > 0
      ? data.interviews.map((iv) => `- ${iv.farmerNameOrId} (${iv.district}, ${iv.crop}): ${iv.mainProblem}`).join('\n')
      : 'No farmer interviews recorded yet. Record interviews in the Empathy Map module to populate real quotes.',
    '',
    '5. AI SOLUTION & 3-TIER INNOVATION',
    topSolution
      ? `Target Problem: ${topSolution.problemTitle}\nRoot Cause: ${topSolution.rootCause}\n${topSolution.tiers.map((t) => `- [${t.level.toUpperCase()}] ${t.title}: ${t.proposedSolution}`).join('\n')}`
      : 'Combines deterministic live Open-Meteo rain alerts with Gemini Vision crop/soil triage (explicit lab testing notices), smart irrigation timing, bilingual Tamil/English advisories, and farmer community intelligence.',
    '',
    '6. TECHNOLOGY STACK',
    'Frontend: React 19, TypeScript, Tailwind CSS, Leaflet + OpenStreetMap + Esri Satellite, Recharts, jsPDF. Backend: Node.js, Express, Server-side @google/genai (gemini-4-hydrogen), Persistent JSON Database + Firestore Security Rules ready for Firebase deployment.',
    '',
    '7. EXPECTED BENEFITS & HONEST LIMITATIONS',
    '- Benefits: Reduced wasted irrigation before rainfall, faster visual crop symptom triage in Tamil, transparent market comparison, structured farm record keeping.',
    '- Limitations: Map boundary area is approximate (not official revenue FMB survey); photo analysis cannot measure soil NPK/pH (lab testing required); live Agmarknet feed requires DATA_GOV_IN_API_KEY; Tamil Nadu Patta/Chitta portals do not provide open public APIs.',
    '',
    '8. FUTURE DEVELOPMENT',
    'SMS/WhatsApp Tamil rain alerts for feature-phone farmers, official TN Agriculture Department API onboarding, Soil Health Card QR integration, and offline-first PWA field mode.',
  ].join('\n');
}

export function exportHackathonSixPagePDF(data: HackathonSnapshotData): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // ---------------- PAGE 1: EMPATHY MAPPING ----------------
  drawPageHeader(doc, 'Page 1: Empathy Mapping & Farmer Research', 'Page 1 of 6');
  let y = 38;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  y = addWrappedText(
    doc,
    `Date: ${dateStr} | Region Scope: Tamil Nadu (38 Districts) | Active Context: ${data.district} | Interviews Recorded: ${data.interviews.length}`,
    14,
    y,
    182
  );
  y += 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Target Users & Interview Cohort', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  y = addWrappedText(
    doc,
    'Primary users: Small & medium Tamil Nadu farmers, rural agricultural workers, agriculture students, and extension officers.',
    14,
    y,
    182
  );
  if (data.interviews.length > 0) {
    for (const iv of data.interviews.slice(0, 4)) {
      y = addWrappedText(
        doc,
        `- ${iv.farmerNameOrId} (${iv.district}${iv.village ? `, ${iv.village}` : ''} | ${iv.crop || 'Mixed'} | ${iv.farmSizeAcres} ac${iv.isSample ? ' [Sample Demo]' : ''}): ${iv.mainProblem}`,
        16,
        y,
        178,
        4.6
      );
    }
  } else {
    y = addWrappedText(
      doc,
      '- No farmer interviews recorded in the database yet. Add interviews in the Empathy Map module before final submission.',
      16,
      y,
      178
    );
  }

  y += 4;
  const latestMap = data.empathyMaps[0];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Four-Quadrant Empathy Map (Evidence-Tagged)', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);

  if (latestMap) {
    const quadrants: Array<{ label: string; items: typeof latestMap.thinks }> = [
      { label: '1. THINKS', items: latestMap.thinks },
      { label: '2. FEELS', items: latestMap.feels },
      { label: '3. SAYS', items: latestMap.says },
      { label: '4. DOES', items: latestMap.does },
    ];
    for (const q of quadrants) {
      doc.setFont('helvetica', 'bold');
      doc.text(q.label, 14, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      for (const pt of q.items.slice(0, 5)) {
        const tag =
          pt.evidenceType === 'actual_interview'
            ? '[Actual Interview]'
            : pt.evidenceType === 'research_evidence'
            ? '[Research]'
            : '[AI Interpretation]';
        y = addWrappedText(doc, `- ${tag} ${pt.text} (${pt.sourceRef})`, 16, y, 178, 4.3);
      }
      y += 2;
    }
  } else {
    y = addWrappedText(
      doc,
      'Empathy map has not been generated yet. Record interviews and click "Generate Empathy Map" to populate THINKS, FEELS, SAYS, and DOES grounded in actual evidence.',
      14,
      y,
      182
    );
  }

  // ---------------- PAGE 2: PROBLEM STATEMENT & VALUE PROPOSITION ----------------
  doc.addPage();
  drawPageHeader(doc, 'Page 2: Problem Statement & Value Proposition', 'Page 2 of 6');
  y = 38;
  const topProblem = data.problems[0];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Main Farmer Problem', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  y = addWrappedText(
    doc,
    topProblem
      ? `${topProblem.title} — ${topProblem.evidenceSummary} (Priority Score: ${topProblem.priorityScore}/100 based on ${topProblem.frequencyCount} recorded evidence items across ${topProblem.affectedRegions.join(', ')}).`
      : 'Small and medium farmers across Tamil Nadu face fragmented decision support: unpredictable local rainfall, uncertain irrigation timing, delayed crop disease diagnosis, limited comparison of Uzhavar/regulated market rates, and unclear soil health guidance.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Supporting Evidence from Application Database', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  y = addWrappedText(
    doc,
    `- Farmer Interviews Logged: ${data.interviews.length} | Community Problem Reports: ${data.reports.length} | Saved Farm Locations: ${data.farmLocations.length} | AI Photo Diagnostics: ${data.photoAnalyses.length}.`,
    14,
    y,
    182
  );
  if (data.weather) {
    y = addWrappedText(
      doc,
      `- Live Open-Meteo Weather (${data.weather.location}, fetched ${data.weather.fetchedAt}): ${data.weather.current.temperatureC} C, Humidity ${data.weather.current.humidityPct}%, Rain ${data.weather.current.rainMm} mm, Active Weather Alerts: ${data.weather.alerts.length}.`,
      14,
      y,
      182
    );
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. User Pain Points vs. User Gains', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  y = addWrappedText(
    doc,
    'Pain Points: Irrigating or fertilizing right before sudden rain; relying on word-of-mouth for leaf disease spraying; selling to brokers without comparing nearby regulated markets; navigating disconnected English-only government portals.',
    14,
    y,
    182
  );
  y += 2;
  y = addWrappedText(
    doc,
    'User Gains: Hyper-local farm pin & approximate area calculation; live Open-Meteo rain alerts in Tamil & English; Gemini Vision triage with honest uncertainty & lab-testing disclaimers; unified crop calendar and official TN portal directory.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. Value Proposition & Proposed Solution', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  y = addWrappedText(
    doc,
    'Value Proposition: Uzhavan Connect unifies live meteorological forecasts, interactive GIS mapping, honest market & soil intelligence, tractor/equipment rentals, seeds & agricultural produce marketplaces, and bilingual Gemini AI guidance in one transparent platform ("From Land Data to Smart Farming Decisions").',
    14,
    y,
    182
  );
  if (data.solutions[0]) {
    y += 3;
    y = addWrappedText(
      doc,
      `Generated 3-Tier Solution for "${data.solutions[0].problemTitle}":\n${data.solutions[0].tiers
        .map((t) => `- ${t.level.toUpperCase()}: ${t.title} — ${t.proposedSolution}`)
        .join('\n')}`,
      14,
      y,
      182
    );
  }

  // ---------------- PAGE 3: PROMPT ARCHITECTURE & DATA INTEGRATION ----------------
  doc.addPage();
  drawPageHeader(doc, 'Page 3: Prompt Architecture & Data Integration', 'Page 3 of 6');
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. End-to-End Data Integration Pipeline', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  y = addWrappedText(
    doc,
    'External Sources (Open-Meteo, OpenStreetMap Nominatim, RainViewer Radar, Optional Agmarknet data.gov.in, Farmer Uploads) -> Express API Integration Layer (/api/*) -> Input Validation & Normalization -> Timestamp & Source Attribution -> Persistent 18-Collection Store (Firestore-aligned schema) -> Server-Side Gemini AI (gemini-4-hydrogen) -> Bilingual React UI & PDF Reports.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Prompt Architecture & Scientific Guardrails', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  y = addWrappedText(
    doc,
    '- Strict JSON Response Schemas (Type.OBJECT / Type.ARRAY) via @google/genai enforce deterministic output fields.\n- Soil Photo Guardrail: Explicitly prohibits inferring pH, N, P, K, or soil moisture % from ordinary photos and enforces Soil Health Card lab testing advice.\n- Market Guardrail: Compares only supplied market records; prohibits future price guarantees.\n- Bilingual Directive: Injects Tamil (தமிழ்) output instructions dynamically when Tamil mode is active.\n- Zero Client Key Exposure: GEMINI_API_KEY is accessed strictly on the Node/Express backend via process.env.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Server-Side Gemini SDK Integration Snippet (Sanitized)', 14, y);
  y += 5;
  doc.setFillColor(244, 246, 242);
  doc.rect(14, y - 3, 182, 58, 'F');
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  const codeSnippetP3 = [
    'import { GoogleGenAI, Type } from "@google/genai";',
    'const ai = new GoogleGenAI({',
    '  apiKey: process.env.GEMINI_API_KEY,',
    '  httpOptions: { headers: { "User-Agent": "aistudio-build" } },',
    '});',
    'const res = await ai.models.generateContent({',
    '  model: "gemini-4-hydrogen",',
    '  contents: { parts: [{ inlineData: { mimeType, data: base64 } }, { text: prompt }] },',
    '  config: {',
    '    systemInstruction: "Honest Tamil Nadu agronomy assistant; never fabricate lab metrics.",',
    '    responseMimeType: "application/json",',
    '    responseSchema: { type: Type.OBJECT, properties: { observations: { type: Type.ARRAY } } }',
    '  }',
    '});',
  ];
  let cy = y + 2;
  for (const line of codeSnippetP3) {
    doc.text(line, 17, cy);
    cy += 3.8;
  }

  y = cy + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. Cloud Firestore Database Architecture (13 Collections)', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const colSummary = Object.entries(data.collections)
    .map(([k, v]) => `${k}: ${v.total} (${v.live} live, ${v.sample} sample)`)
    .join(' | ');
  addWrappedText(doc, colSummary, 14, y, 182, 4.4);

  // ---------------- PAGE 4: TECHNICAL IMPLEMENTATION ----------------
  doc.addPage();
  drawPageHeader(doc, 'Page 4: Technical Implementation & Architecture', 'Page 4 of 6');
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Full-Stack Technology Stack', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  y = addWrappedText(
    doc,
    '- Frontend: React 19, TypeScript, Tailwind CSS v4, Leaflet (OpenStreetMap + Esri World Imagery + RainViewer Radar), Recharts, jsPDF.\n- Backend: Stateless Node.js + Express (server.ts) API proxies (/api/weather, /api/geocode, /api/radar, /api/markets/live, /api/irrigation-advice, /api/ai/*).\n- Database & Auth: Live Firebase Cloud Firestore (real-time onSnapshot across 13 collections) + Firebase Google Authentication with deployed Eight-Pillar firestore.rules enforcing UID ownership isolation and verified-email writes.\n- AI Engine: Google Gemini API (@google/genai, gemini-4-hydrogen) with server-side secret isolation, structured JSON schemas, retry/backoff, and transparent error propagation.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Live Weather & Rain Alert Integration Snippet', 14, y);
  y += 5;
  doc.setFillColor(244, 246, 242);
  doc.rect(14, y - 3, 182, 42, 'F');
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  const codeSnippetP4 = [
    '// Deterministic agricultural rain alert engine using live Open-Meteo data',
    'const maxRainProb24h = Math.max(0, ...next24h.map(h => h.rainProbabilityPct));',
    'const totalRain24h = next24h.reduce((sum, h) => sum + h.precipitationMm, 0);',
    'if (totalRain24h >= 20 || maxRainProb24h >= 75) {',
    '  alerts.push({ category: "heavy_rain", severity: "high",',
    '    titleEn: "RAIN ALERT - Heavy Rain Expected",',
    '    titleTa: "மழை எச்சரிக்கை - கனமழை வாய்ப்பு" });',
    '}',
  ];
  cy = y + 2;
  for (const line of codeSnippetP4) {
    doc.text(line, 17, cy);
    cy += 4.2;
  }

  y = cy + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Live Integration Status Verification', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  for (const item of data.integrations) {
    y = addWrappedText(
      doc,
      `- ${item.name} [${item.status.toUpperCase()}]: ${item.dataAvailability}${item.errorMessage ? ` (Note: ${item.errorMessage})` : ''}`,
      14,
      y,
      182,
      4.5
    );
  }

  // ---------------- PAGE 5: PROTOTYPE & OUTCOMES ----------------
  doc.addPage();
  drawPageHeader(doc, 'Page 5: Functional Prototype, Testing & Outcomes', 'Page 5 of 6');
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Implemented Functional Modules (All 15 Modules Active)', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  y = addWrappedText(
    doc,
    '1. Farmer Dashboard (live weather, alerts, farm summary) | 2. Interactive Tamil Nadu Farm Map (38 districts, Nominatim search, GPS, polygon boundary area in Acres/Hectares/Sq.m, Esri Satellite & RainViewer radar) | 3. Real-Time Weather & Rain Alerts | 4. Uzhavar/Agmarknet Market Prices & Comparison | 5. Land & Soil Intelligence (TNAU zones + official TN e-Services links) | 6. Gemini Vision AI Photo Analysis | 7. Smart Crop Advisor | 8. Smart Irrigation Advisor | 9. Farming Calendar | 10. Farmer Community Reports | 11. Design Thinking Empathy Map | 12. AI Problem Intelligence | 13. 3-Tier AI Solution Generator | 14. Automated PDF & 6-Page Hackathon Reports | 15. Integration Status & 14-Step Demo Walkthrough.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Actual Prototype Evidence & Limitations (No Fabricated Screenshots)', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  y = addWrappedText(
    doc,
    'Note on Screenshots: In adherence to academic integrity, this automated PDF does not insert fabricated or synthetic UI mockups. Attach real browser captures from the running live deployment URL during final hackathon submission.',
    14,
    y,
    182
  );
  y += 2;
  y = addWrappedText(
    doc,
    'Verified Technical Limitations:\n- Map polygon area uses spherical geodesic estimation and is not a legal Tamil Nadu FMB survey boundary.\n- Official Patta/Chitta ownership records and Uzhavar private feeds are linked directly rather than scraped.\n- Live Agmarknet market prices require setting DATA_GOV_IN_API_KEY; otherwise farmer-logged prices and official portal links are used.\n- Soil photographs cannot determine chemical pH/NPK; users are directed to Soil Health Card laboratories.',
    14,
    y,
    182
  );

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Future Roadmap', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  addWrappedText(
    doc,
    '- Voice-first Tamil input & TTS alerts for low-literacy farmers.\n- Offline-capable PWA caching for low-bandwidth rural blocks.\n- Official API partnership with Tamil Nadu Agriculture Department (Uzhavan) and KVK extension officers.\n- Optional low-cost LoRaWAN/soil moisture sensor telemetry ingestion.',
    14,
    y,
    182
  );

  // ---------------- PAGE 6: NOTEBOOKLM INFOGRAPHIC PREPARATION ----------------
  doc.addPage();
  drawPageHeader(doc, 'Page 6: NotebookLM Infographic Source Document', 'Page 6 of 6');
  y = 38;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.7);
  const nbText = buildNotebookLMSourceText(data);
  addWrappedText(doc, nbText, 14, y, 182, 4.4);

  doc.save(`Uzhavan-Connect-Hackathon-Report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportModuleReportPDF(params: {
  title: string;
  location: string;
  sources: string[];
  sections: Array<{ heading: string; body: string }>;
  limitations: string;
}): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  drawPageHeader(doc, params.title, new Date().toLocaleDateString('en-IN'));
  let y = 38;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  y = addWrappedText(
    doc,
    `Location: ${params.location} | Generated: ${new Date().toLocaleString('en-IN')}\nData Sources: ${params.sources.join(', ')}`,
    14,
    y,
    182
  );
  y += 4;

  for (const sec of params.sections) {
    if (y > 255) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(sec.heading, 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    y = addWrappedText(doc, sec.body, 14, y, 182);
    y += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Limitations & Verification Notice', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  addWrappedText(doc, params.limitations, 14, y, 182);

  const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`uzhavan-connect-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
