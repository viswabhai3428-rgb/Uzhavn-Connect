import React, { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveIdentifiedProblems } from '../lib/firestoreStore';
import type {
  FarmerInterviewRecord,
  FarmerReportRecord,
  IdentifiedProblemRecord,
  Language,
  WeatherPayload,
} from '../types';

interface ProblemIntelligenceViewProps {
  language: Language;
  interviews: FarmerInterviewRecord[];
  reports: FarmerReportRecord[];
  marketCount: number;
  problems: IdentifiedProblemRecord[];
  weather: WeatherPayload | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSendToSolutions: (problem: IdentifiedProblemRecord) => void;
}

export const ProblemIntelligenceView: React.FC<ProblemIntelligenceViewProps> = ({
  language,
  interviews,
  reports,
  marketCount,
  problems,
  weather,
  isSignedIn,
  onSignIn,
  onSendToSolutions,
}) => {
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (!isSignedIn) {
      setError('Please sign in with Google to run Problem Intelligence and persist prioritized problems to Firestore.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const weatherSummary = weather
        ? `${weather.location}: ${weather.current.temperatureC}°C, ${weather.alerts.length} active alerts`
        : 'Open-Meteo weather connected';
      const res = await apiRequest<{
        problems: Array<Omit<IdentifiedProblemRecord, 'id' | 'timestamp'>>;
      }>('/api/ai/problems-analyze', {
        method: 'POST',
        body: JSON.stringify({
          interviews,
          reports,
          weatherSummary,
          marketCount,
          language,
        }),
      });
      await saveIdentifiedProblems(res.problems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Problem intelligence analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'AI பிரச்சனை பகுப்பாய்வு & முன்னுரிமை' : 'AI Problem Intelligence'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            Synthesizes recorded farmer interviews ({interviews.length}) and community reports ({reports.length}) to rank real agricultural problems without fabricating counts.
          </p>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={analyzing || (interviews.length === 0 && reports.length === 0)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {analyzing ? 'Analyzing Evidence...' : 'Run Problem Intelligence'}
        </button>
      </div>

      {/* Transparent Priority Formula Note */}
      <div className="rounded-xl border border-[#E4E7DF] bg-[#FAFBFA] p-4 text-xs text-[#4E5D53]">
        <strong>Transparent Priority Formula (0–100):</strong> Computed directly from actual Firestore evidence — Severity (30%) + Urgency (25%) + Normalized Evidence Frequency (25%) + Technical Feasibility (20%). Evidence base currently holds{' '}
        <span className="font-mono-num font-semibold text-[#18221C]">{interviews.length}</span> interviews and{' '}
        <span className="font-mono-num font-semibold text-[#18221C]">{reports.length}</span> community reports.
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] flex items-center justify-between gap-2">
          <span>{error}</span>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Sign in with Google
            </button>
          )}
        </div>
      )}

      {problems.length === 0 ? (
        <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
          No prioritized problems analyzed yet. Ensure at least one farmer interview or community report is recorded, then click <strong>Run Problem Intelligence</strong>.
        </section>
      ) : (
        <div className="space-y-4">
          {problems.map((p, index) => (
            <section
              key={p.id}
              className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#5E6E63]">
                    Rank #{index + 1} · {p.category} · {p.source} ·{' '}
                    <span className="font-mono-num">{formatTimestamp(p.timestamp)}</span>
                    {p.isSample ? ' · Sample Demo Evidence' : ''}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-[#18221C]">{p.title}</h2>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-[#5E6E63]">Priority Score</p>
                    <p className="text-xl font-bold font-mono-num text-[#1B5E3A]">
                      {p.priorityScore}
                      <span className="text-xs font-normal text-[#5E6E63]">/100</span>
                    </p>
                  </div>
                  <button
                    onClick={() => onSendToSolutions(p)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1B5E3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer"
                  >
                    Generate Solutions
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-sm text-[#4E5D53] leading-relaxed">{p.evidenceSummary}</p>

              {/* Quantitative Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-[#ECEFE8] text-xs">
                <div>
                  <span className="text-[#5E6E63] block">Evidence Count</span>
                  <span className="font-mono-num font-semibold text-[#18221C]">{p.frequencyCount} records</span>
                </div>
                <div>
                  <span className="text-[#5E6E63] block">Users Affected</span>
                  <span className="font-mono-num font-semibold text-[#18221C]">{p.usersAffected}</span>
                </div>
                <div>
                  <span className="text-[#5E6E63] block">Severity</span>
                  <span className="font-mono-num font-semibold text-[#B91C1C]">{p.severityScore}/10</span>
                </div>
                <div>
                  <span className="text-[#5E6E63] block">Urgency</span>
                  <span className="font-mono-num font-semibold text-[#B45309]">{p.urgencyScore}/10</span>
                </div>
                <div>
                  <span className="text-[#5E6E63] block">Feasibility</span>
                  <span className="font-mono-num font-semibold text-[#15803D]">{p.feasibilityScore}/10</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#ECEFE8] text-xs">
                <div>
                  <span className="font-semibold text-[#18221C]">Affected Regions: </span>
                  <span className="text-[#4E5D53]">{p.affectedRegions.join(', ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#18221C]">Affected Crops: </span>
                  <span className="text-[#4E5D53]">{p.affectedCrops.join(', ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#18221C]">Possible Root Causes: </span>
                  <span className="text-[#4E5D53]">{p.possibleRootCauses.join('; ')}</span>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
