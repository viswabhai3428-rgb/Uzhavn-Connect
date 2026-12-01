import { GoogleGenAI, Type } from '@google/genai';
import type { Language } from '../src/types.ts';
import { markIntegrationResult } from './integrations.ts';

const MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    markIntegrationResult('gemini_ai', false, 'GEMINI_API_KEY is not set in server environment.', 'requires_key');
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function langInstruction(language: Language): string {
  return language === 'ta'
    ? 'Respond in clear, simple, natural Tamil (தமிழ்) that Tamil Nadu farmers can easily read and act on. Keep JSON property names in English exactly as defined in the schema, while writing all string values in simple Tamil (you may include standard crop/scientific names in parentheses).'
    : 'Respond in clear, practical, farmer-friendly English suitable for Tamil Nadu agriculture.';
}

async function callGeminiJson<T>(params: {
  contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
}): Promise<T> {
  const ai = getGeminiClient();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }
      const parsed = JSON.parse(text) as T;
      markIntegrationResult('gemini_ai', true);
      return parsed;
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }
  const msg = lastError instanceof Error ? lastError.message : 'Gemini request failed';
  markIntegrationResult('gemini_ai', false, msg);
  throw new Error(msg);
}

export async function analyzeFarmPhoto(input: {
  base64Data: string;
  mimeType: string;
  category: string;
  district: string;
  notes?: string;
  language: Language;
}) {
  const isSoil = input.category === 'soil';
  const prompt = [
    `Analyze this uploaded agricultural image from ${input.district} district, Tamil Nadu.`,
    `Submitted category: ${input.category}.`,
    input.notes ? `Farmer notes: ${input.notes}` : '',
    isSoil
      ? 'IMPORTANT SOIL RULE: Describe ONLY visible texture, colour, surface moisture appearance, and possible general soil characteristics. NEVER claim exact pH, Nitrogen (N), Phosphorus (P), Potassium (K), or moisture percentage from a photograph. Always populate soilLabTestingNotice explaining that official laboratory soil testing (Soil Health Card) is required for accurate chemical measurements.'
      : 'IMPORTANT CROP DIAGNOSTIC RULE: If the image is blurry, dark, distant, or unclear, clearly say so and avoid claiming an exact diagnosis. Provide practical, safe next steps and state clearly whether confirmation by a local Tamil Nadu Agricultural Officer / TNAU KVK expert is recommended before purchasing chemical pesticides.',
    langInstruction(input.language),
  ]
    .filter(Boolean)
    .join('\n');

  return callGeminiJson<{
    observations: string[];
    possibleCrop: string;
    visibleSymptoms: string[];
    possibleDiseaseOrPest: string;
    confidenceLevel: string;
    possibleCauses: string[];
    recommendedNextSteps: string[];
    preventionSuggestions: string[];
    expertConfirmationRecommended: boolean;
    expertConfirmationReason: string;
    soilLabTestingNotice: string;
    disclaimer: string;
  }>({
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: input.mimeType,
            data: input.base64Data,
          },
        },
        { text: prompt },
      ],
    },
    systemInstruction:
      'You are an honest, scientifically careful agricultural visual triage assistant for Tamil Nadu farmers. Never fabricate certainty or lab chemical readings from photos.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        observations: { type: Type.ARRAY, items: { type: Type.STRING } },
        possibleCrop: { type: Type.STRING },
        visibleSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
        possibleDiseaseOrPest: { type: Type.STRING },
        confidenceLevel: { type: Type.STRING },
        possibleCauses: { type: Type.ARRAY, items: { type: Type.STRING } },
        recommendedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
        preventionSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        expertConfirmationRecommended: { type: Type.BOOLEAN },
        expertConfirmationReason: { type: Type.STRING },
        soilLabTestingNotice: { type: Type.STRING },
        disclaimer: { type: Type.STRING },
      },
      required: [
        'observations',
        'possibleCrop',
        'visibleSymptoms',
        'possibleDiseaseOrPest',
        'confidenceLevel',
        'possibleCauses',
        'recommendedNextSteps',
        'preventionSuggestions',
        'expertConfirmationRecommended',
        'expertConfirmationReason',
        'disclaimer',
      ],
    },
  });
}

export async function generateCropRecommendations(input: {
  district: string;
  agroClimaticZone: string;
  soilType: string;
  farmAreaAcres: number;
  waterAvailability: string;
  season: string;
  weatherSummary: string;
  preferences: string;
  language: Language;
}) {
  const prompt = [
    `Recommend 4 suitable crops for a farmer in ${input.district} district, Tamil Nadu (${input.agroClimaticZone}).`,
    `Verified & Farmer-Entered Inputs:`,
    `- Soil type: ${input.soilType}`,
    `- Approximate farm area: ${input.farmAreaAcres} acres`,
    `- Water availability: ${input.waterAvailability}`,
    `- Season: ${input.season}`,
    `- Live weather context (Open-Meteo): ${input.weatherSummary}`,
    `- Farmer preferences: ${input.preferences || 'None specified'}`,
    `STRICT RULES: Do NOT provide unsupported yield tonnage or profit guarantees. Clearly distinguish verified inputs from AI agronomic reasoning. Cite only actual supporting data sources passed above or TNAU regional reference.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    recommendations: Array<{
      cropName: string;
      reason: string;
      suitableSeason: string;
      waterRequirements: string;
      expectedDuration: string;
      risks: string[];
      supportingDataSources: string[];
    }>;
    disclaimer: string;
  }>({
    contents: prompt,
    systemInstruction:
      'You are a Tamil Nadu agronomy advisor aligned with TNAU cropping seasons (Kuruvai, Samba, Thaladi, Navarai, Kar, Pishanam). Never promise yields or financial profits.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        recommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              cropName: { type: Type.STRING },
              reason: { type: Type.STRING },
              suitableSeason: { type: Type.STRING },
              waterRequirements: { type: Type.STRING },
              expectedDuration: { type: Type.STRING },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
              supportingDataSources: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'cropName',
              'reason',
              'suitableSeason',
              'waterRequirements',
              'expectedDuration',
              'risks',
              'supportingDataSources',
            ],
          },
        },
        disclaimer: { type: Type.STRING },
      },
      required: ['recommendations', 'disclaimer'],
    },
  });
}

export async function generateIrrigationAdvice(input: {
  crop: string;
  growthStage: string;
  soilType: string;
  district: string;
  farmerObservedMoisture: string;
  weatherSummary: string;
  language: Language;
}) {
  const prompt = [
    `Generate a practical irrigation decision for a farm in ${input.district}, Tamil Nadu.`,
    `- Crop: ${input.crop}`,
    `- Growth stage: ${input.growthStage}`,
    `- Soil type: ${input.soilType}`,
    `- Farmer-reported soil feel (optional, manual observation): ${input.farmerObservedMoisture || 'Not provided'}`,
    `- Verified live Open-Meteo weather & rain forecast: ${input.weatherSummary}`,
    `STRICT RULES: Never claim to measure soil moisture via sensor. State clearly in sensorDisclaimer that no IoT soil moisture sensor is connected and the farmer should physically inspect root-zone soil before irrigating.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    recommendation: string;
    urgency: 'low' | 'moderate' | 'high';
    reason: string;
    rainForecastConsideration: string;
    waterSavingSuggestions: string[];
    sensorDisclaimer: string;
  }>({
    contents: prompt,
    systemInstruction:
      'You are a smart water-conservation irrigation advisor for Tamil Nadu farmers. Base rain guidance strictly on the supplied Open-Meteo numbers.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        recommendation: { type: Type.STRING },
        urgency: { type: Type.STRING },
        reason: { type: Type.STRING },
        rainForecastConsideration: { type: Type.STRING },
        waterSavingSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        sensorDisclaimer: { type: Type.STRING },
      },
      required: [
        'recommendation',
        'urgency',
        'reason',
        'rainForecastConsideration',
        'waterSavingSuggestions',
        'sensorDisclaimer',
      ],
    },
  });
}

export async function generateFarmingCalendarAI(input: {
  crop: string;
  district: string;
  sowingDate: string;
  weatherSummary: string;
  language: Language;
}) {
  const prompt = [
    `Create an actionable 8-task farming calendar for ${input.crop} sown on ${input.sowingDate} in ${input.district}, Tamil Nadu.`,
    `Include tasks covering all stages: sowing, irrigation, fertilizer, inspection, pest_monitoring, and harvesting.`,
    `Current live Open-Meteo weather context: ${input.weatherSummary}`,
    `For each task, provide realistic dayOffset (integer days from sowingDate), stage (must be one of: sowing, irrigation, fertilizer, inspection, pest_monitoring, harvesting), title, description, and weatherNote.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    tasks: Array<{
      dayOffset: number;
      stage: 'sowing' | 'irrigation' | 'fertilizer' | 'inspection' | 'pest_monitoring' | 'harvesting';
      title: string;
      description: string;
      weatherNote: string;
    }>;
  }>({
    contents: prompt,
    systemInstruction:
      'You are a Tamil Nadu crop scheduling assistant. Provide practical stage milestones aligned with Tamil Nadu agronomy.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dayOffset: { type: Type.INTEGER },
              stage: { type: Type.STRING },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              weatherNote: { type: Type.STRING },
            },
            required: ['dayOffset', 'stage', 'title', 'description', 'weatherNote'],
          },
        },
      },
      required: ['tasks'],
    },
  });
}

export async function analyzeMarketComparisonAI(input: {
  crop: string;
  district: string;
  records: Array<{ market: string; district: string; minPrice: number; maxPrice: number; modalPrice: number; date: string; source: string }>;
  language: Language;
}) {
  const prompt = [
    `Analyze the following recorded agricultural market prices for ${input.crop} (${input.district || 'Tamil Nadu'}).`,
    `Records JSON: ${JSON.stringify(input.records)}`,
    `Explain clearly which market has the highest and lowest available modal price, the price spread, and practical transport/timing considerations.`,
    `STRICT RULE: Do NOT predict or guarantee future market prices. Only analyze the supplied records.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    summary: string;
    highestMarketInsight: string;
    spreadAnalysis: string;
    cautionNote: string;
  }>({
    contents: prompt,
    systemInstruction:
      'You are an agricultural market analyst for Tamil Nadu farmers. Never forecast or guarantee future commodity prices.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        highestMarketInsight: { type: Type.STRING },
        spreadAnalysis: { type: Type.STRING },
        cautionNote: { type: Type.STRING },
      },
      required: ['summary', 'highestMarketInsight', 'spreadAnalysis', 'cautionNote'],
    },
  });
}

export async function synthesizeCommunityReportsAI(input: {
  reports: Array<{ title: string; category: string; district: string; village: string; crop: string; description: string; date: string; isSample?: boolean }>;
  language: Language;
}) {
  const prompt = [
    `Analyze ONLY these actual recorded farmer community reports from our database (${input.reports.length} records):`,
    JSON.stringify(input.reports),
    `Identify recurring patterns across districts, crops, and categories. Never invent extra reports or counts not present in the JSON above.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    headlineInsight: string;
    keyPatterns: string[];
    affectedDistrictsSummary: string;
    recommendedCommunityAction: string;
  }>({
    contents: prompt,
    systemInstruction:
      'You analyze actual farmer community reports strictly grounded in the provided database records. Never fabricate statistics.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        headlineInsight: { type: Type.STRING },
        keyPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
        affectedDistrictsSummary: { type: Type.STRING },
        recommendedCommunityAction: { type: Type.STRING },
      },
      required: ['headlineInsight', 'keyPatterns', 'affectedDistrictsSummary', 'recommendedCommunityAction'],
    },
  });
}

export async function generateEmpathyMapAI(input: {
  interviews: Array<{
    id: string;
    farmerNameOrId: string;
    district: string;
    village: string;
    crop: string;
    mainProblem: string;
    answers: Record<string, string>;
  }>;
  language: Language;
}) {
  const prompt = [
    `Create a structured Design Thinking Empathy Map strictly grounded in these ${input.interviews.length} recorded farmer interviews:`,
    JSON.stringify(input.interviews),
    `Generate points for all four quadrants: thinks, feels, says, does.`,
    `For EVERY point, set evidenceType to either "actual_interview" (directly stated/evidenced in the interview answers above) or "ai_interpretation" (an analytical inference derived from the interviews) or "research_evidence" (if citing general Tamil Nadu agronomic context). Always put the interviewee ID/label or "AI synthesis" in sourceRef.`,
    `Aim for rich, non-repetitive points (up to 6-10 per quadrant depending on what the interviews genuinely support — never fabricate fake quotes!).`,
    langInstruction(input.language),
  ].join('\n');

  const pointSchema = {
    type: Type.OBJECT,
    properties: {
      text: { type: Type.STRING },
      evidenceType: { type: Type.STRING },
      sourceRef: { type: Type.STRING },
    },
    required: ['text', 'evidenceType', 'sourceRef'],
  };

  return callGeminiJson<{
    targetUsersSummary: string;
    thinks: Array<{ text: string; evidenceType: 'actual_interview' | 'research_evidence' | 'ai_interpretation'; sourceRef: string }>;
    feels: Array<{ text: string; evidenceType: 'actual_interview' | 'research_evidence' | 'ai_interpretation'; sourceRef: string }>;
    says: Array<{ text: string; evidenceType: 'actual_interview' | 'research_evidence' | 'ai_interpretation'; sourceRef: string }>;
    does: Array<{ text: string; evidenceType: 'actual_interview' | 'research_evidence' | 'ai_interpretation'; sourceRef: string }>;
    summaryNote: string;
  }>({
    contents: prompt,
    systemInstruction:
      'You are a Design Thinking researcher. Ground every empathy quadrant point transparently in the supplied interviews and label AI interpretations explicitly.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        targetUsersSummary: { type: Type.STRING },
        thinks: { type: Type.ARRAY, items: pointSchema },
        feels: { type: Type.ARRAY, items: pointSchema },
        says: { type: Type.ARRAY, items: pointSchema },
        does: { type: Type.ARRAY, items: pointSchema },
        summaryNote: { type: Type.STRING },
      },
      required: ['targetUsersSummary', 'thinks', 'feels', 'says', 'does', 'summaryNote'],
    },
  });
}

export async function identifyProblemsAI(input: {
  interviews: unknown[];
  reports: unknown[];
  weatherSummary: string;
  marketCount: number;
  language: Language;
}) {
  const prompt = [
    `Analyze the actual collected records below to identify the major farmer problems for Problem Intelligence.`,
    `Interviews (${input.interviews.length}): ${JSON.stringify(input.interviews)}`,
    `Community Reports (${input.reports.length}): ${JSON.stringify(input.reports)}`,
    `Live Weather Context: ${input.weatherSummary}`,
    `Recorded Market Entries: ${input.marketCount}`,
    `STRICT RULES:`,
    `- frequencyCount and usersAffected MUST reflect actual counts from the supplied interviews and reports (never invent inflated counts!).`,
    `- Score severityScore (1-10), urgencyScore (1-10), feasibilityScore (1-10).`,
    `- List actual affectedRegions and affectedCrops found in the data, plus possibleRootCauses and a concise evidenceSummary.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    problems: Array<{
      title: string;
      category: string;
      frequencyCount: number;
      usersAffected: number;
      severityScore: number;
      urgencyScore: number;
      feasibilityScore: number;
      affectedRegions: string[];
      affectedCrops: string[];
      possibleRootCauses: string[];
      evidenceSummary: string;
    }>;
  }>({
    contents: prompt,
    systemInstruction:
      'You are an evidence-based agricultural systems analyst. Never invent user counts beyond the provided dataset.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        problems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              frequencyCount: { type: Type.INTEGER },
              usersAffected: { type: Type.INTEGER },
              severityScore: { type: Type.INTEGER },
              urgencyScore: { type: Type.INTEGER },
              feasibilityScore: { type: Type.INTEGER },
              affectedRegions: { type: Type.ARRAY, items: { type: Type.STRING } },
              affectedCrops: { type: Type.ARRAY, items: { type: Type.STRING } },
              possibleRootCauses: { type: Type.ARRAY, items: { type: Type.STRING } },
              evidenceSummary: { type: Type.STRING },
            },
            required: [
              'title',
              'category',
              'frequencyCount',
              'usersAffected',
              'severityScore',
              'urgencyScore',
              'feasibilityScore',
              'affectedRegions',
              'affectedCrops',
              'possibleRootCauses',
              'evidenceSummary',
            ],
          },
        },
      },
      required: ['problems'],
    },
  });
}

export async function generateSolutionsAI(input: {
  problemTitle: string;
  evidenceSummary: string;
  affectedRegions: string[];
  affectedCrops: string[];
  rootCauses: string[];
  language: Language;
}) {
  const prompt = [
    `Generate a comprehensive 3-tier solution blueprint for this identified Tamil Nadu farmer problem:`,
    `- Problem: ${input.problemTitle}`,
    `- Evidence: ${input.evidenceSummary}`,
    `- Affected Regions: ${input.affectedRegions.join(', ')}`,
    `- Affected Crops: ${input.affectedCrops.join(', ')}`,
    `- Root Causes: ${input.rootCauses.join('; ')}`,
    `Generate EXACTLY 3 tiers in the tiers array with level values: "simple", "technology_based", and "innovative".`,
    `Include honest limitations and realistic feasibility for rural Tamil Nadu.`,
    langInstruction(input.language),
  ].join('\n');

  return callGeminiJson<{
    problemStatement: string;
    rootCause: string;
    targetUsers: string;
    tiers: Array<{
      level: 'simple' | 'technology_based' | 'innovative';
      title: string;
      proposedSolution: string;
      technicalImplementation: string;
      expectedBenefit: string;
      limitations: string;
      feasibility: string;
    }>;
  }>({
    contents: prompt,
    systemInstruction:
      'You are an agricultural innovation architect mentoring a Design Thinking Hackathon team in Tamil Nadu. Provide realistic, actionable 3-tier solutions with honest limitations.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        problemStatement: { type: Type.STRING },
        rootCause: { type: Type.STRING },
        targetUsers: { type: Type.STRING },
        tiers: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              level: { type: Type.STRING },
              title: { type: Type.STRING },
              proposedSolution: { type: Type.STRING },
              technicalImplementation: { type: Type.STRING },
              expectedBenefit: { type: Type.STRING },
              limitations: { type: Type.STRING },
              feasibility: { type: Type.STRING },
            },
            required: [
              'level',
              'title',
              'proposedSolution',
              'technicalImplementation',
              'expectedBenefit',
              'limitations',
              'feasibility',
            ],
          },
        },
      },
      required: ['problemStatement', 'rootCause', 'targetUsers', 'tiers'],
    },
  });
}

// =========================================================================
// GOOGLE MAPS GROUNDING — Nearby Agri Offices, Soil Labs & Uzhavar Sandhais
// =========================================================================

export async function findNearbyAgriPlacesWithMaps(input: {
  query: string;
  lat: number;
  lng: number;
  district: string;
  language: Language;
}) {
  const ai = getGeminiClient();
  const prompt = [
    `Find real agricultural places near latitude ${input.lat.toFixed(5)}, longitude ${input.lng.toFixed(5)} in ${input.district} district, Tamil Nadu, India.`,
    `Farmer query: ${input.query}`,
    `Provide concise, practical information (names, approximate area/address, services relevant to Tamil Nadu farmers) grounded strictly in Google Maps data. Do not invent phone numbers or offices that are not grounded.`,
    input.language === 'ta'
      ? 'Respond in clear, farmer-friendly Tamil (தமிழ்), keeping official place names recognizable.'
      : 'Respond in clear, concise English.',
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: input.lat,
              longitude: input.lng,
            },
          },
        },
      },
    });

    const text = (response.text ?? '').trim();
    const rawChunks =
      (response.candidates?.[0]?.groundingMetadata?.groundingChunks as Array<{
        maps?: {
          title?: string;
          uri?: string;
          placeAnswerSources?: {
            reviewSnippets?: Array<{ content?: string; text?: string }>;
          };
        };
      }>) || [];

    const seenUris = new Set<string>();
    const places: Array<{ title: string; uri: string; snippets: string[] }> = [];

    for (const chunk of rawChunks) {
      const m = chunk?.maps;
      if (!m?.uri) continue;
      if (seenUris.has(m.uri)) continue;
      seenUris.add(m.uri);
      const snippets = (m.placeAnswerSources?.reviewSnippets || [])
        .map((s) => (s.content || s.text || '').trim())
        .filter(Boolean)
        .slice(0, 2);
      places.push({
        title: m.title || 'Google Maps Place',
        uri: m.uri,
        snippets,
      });
    }

    markIntegrationResult('gemini_ai', true);
    return {
      text: text || 'No grounded place details were returned for this query.',
      places,
      query: input.query,
      lat: input.lat,
      lng: input.lng,
      source: 'Google Maps Grounding via Gemini (gemini-4-hydrogen)',
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Maps grounding request failed.';
    markIntegrationResult('gemini_ai', false, msg);
    throw new Error(msg);
  }
}

// =========================================================================
// MULTI-TURN BILINGUAL GEMINI FARMING ASSISTANT CHATBOT
// =========================================================================

export async function chatWithAgriAssistant(input: {
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  context: {
    district: string;
    agroClimaticZone?: string;
    farmName?: string;
    soilType?: string;
    currentCrop?: string;
    weatherSummary?: string;
  };
  language: Language;
  fastMode?: boolean;
}) {
  const ai = getGeminiClient();
  const selectedModel = input.fastMode ? 'gemini-3.1-flash-lite' : MODEL;

  const systemInstruction = [
    'You are Uzhavan Connect, a practical, scientifically honest farming assistant for farmers in Tamil Nadu, India.',
    `Active Farmer Context: District = ${input.context.district}${input.context.agroClimaticZone ? ` (${input.context.agroClimaticZone})` : ''}.`,
    input.context.farmName ? `Active Farm = ${input.context.farmName}.` : '',
    input.context.soilType ? `Soil Type = ${input.context.soilType}.` : '',
    input.context.currentCrop ? `Current Crop = ${input.context.currentCrop}.` : '',
    input.context.weatherSummary ? `Live Open-Meteo Weather = ${input.context.weatherSummary}.` : '',
    'HONESTY RULES:',
    '- Base weather statements ONLY on the Live Open-Meteo Weather supplied above; if unavailable, say so clearly.',
    '- Never invent live mandi prices, Patta/Chitta records, or laboratory soil NPK/pH measurements.',
    '- Recommend consulting the local Tamil Nadu Agricultural Officer / TNAU Krishi Vigyan Kendra (KVK) before applying restricted chemical pesticides.',
    '- Use clear bullet points and actionable next steps tailored to Tamil Nadu seasons (Kuruvai, Samba, Thaladi, Navarai, Kar, Pishanam).',
    input.language === 'ta'
      ? 'Respond in clear, natural Tamil (தமிழ்) that rural Tamil Nadu farmers can easily read and act on.'
      : 'Respond in clear, concise, practical English.',
  ]
    .filter(Boolean)
    .join('\n');

  const contents = input.messages
    .filter((m) => m.text && m.text.trim().length > 0)
    .slice(-16)
    .map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text.trim() }],
    }));

  if (contents.length === 0) {
    throw new Error('Please enter a farming question to start the conversation.');
  }

  try {
    const response = await ai.models.generateContent({
      model: selectedModel,
      contents,
      config: {
        systemInstruction,
      },
    });
    const reply = (response.text ?? '').trim();
    if (!reply) {
      throw new Error('Gemini returned an empty reply.');
    }
    markIntegrationResult('gemini_ai', true);
    return {
      reply,
      modelUsed: selectedModel,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini chat request failed.';
    markIntegrationResult('gemini_ai', false, msg);
    throw new Error(msg);
  }
}

export async function pingGeminiHealth(): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  message: string;
}> {
  const started = Date.now();
  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: 'Reply with only the single word: OK',
    });
    const text = (response.text ?? '').trim();
    markIntegrationResult('gemini_ai', true);
    return {
      ok: Boolean(text),
      model: 'gemini-3.1-flash-lite',
      latencyMs: Date.now() - started,
      message: `Gemini API responded (${text.slice(0, 24)}).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini ping failed.';
    markIntegrationResult('gemini_ai', false, msg);
    return {
      ok: false,
      model: 'gemini-3.1-flash-lite',
      latencyMs: Date.now() - started,
      message: msg,
    };
  }
}

