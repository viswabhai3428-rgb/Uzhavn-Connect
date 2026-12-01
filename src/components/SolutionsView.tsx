import React, { useEffect, useState } from 'react';
import { Lightbulb, Sparkles } from 'lucide-react';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveSolutionBlueprint } from '../lib/firestoreStore';
import type { IdentifiedProblemRecord, Language, SolutionRecord } from '../types';

interface SolutionsViewProps {
  language: Language;
  problems: IdentifiedProblemRecord[];
  solutions: SolutionRecord[];
  preselectedProblem: IdentifiedProblemRecord | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const SolutionsView: React.FC<SolutionsViewProps> = ({
  language,
  problems,
  solutions,
  preselectedProblem,
  isSignedIn,
  onSignIn,
}) => {
  const [selectedProblemId, setSelectedProblemId] = useState<string>(
    preselectedProblem?.id || problems[0]?.id || 'custom'
  );
  const [customTitle, setCustomTitle] = useState(preselectedProblem?.title || '');
  const [customEvidence, setCustomEvidence] = useState(preselectedProblem?.evidenceSummary || '');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSolution, setActiveSolution] = useState<SolutionRecord | null>(solutions[0] || null);

  useEffect(() => {
    if (preselectedProblem) {
      setSelectedProblemId(preselectedProblem.id);
      setCustomTitle(preselectedProblem.title);
      setCustomEvidence(preselectedProblem.evidenceSummary);
    }
  }, [preselectedProblem]);

  const handleProblemSelect = (id: string) => {
    setSelectedProblemId(id);
    const found = problems.find((p) => p.id === id);
    if (found) {
      setCustomTitle(found.title);
      setCustomEvidence(found.evidenceSummary);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = problems.find((p) => p.id === selectedProblemId);
    const problemTitle = chosen ? chosen.title : customTitle.trim();
    if (!problemTitle) {
      setError('Select an identified problem or type a problem statement.');
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const res = await apiRequest<{
        solution: Omit<SolutionRecord, 'id' | 'userId' | 'timestamp'>;
      }>('/api/ai/solutions-generate', {
        method: 'POST',
        body: JSON.stringify({
          problemId: chosen?.id || 'custom',
          problemTitle,
          evidenceSummary: chosen?.evidenceSummary || customEvidence,
          affectedRegions: chosen?.affectedRegions || ['Tamil Nadu'],
          affectedCrops: chosen?.affectedCrops || ['Paddy'],
          rootCauses: chosen?.possibleRootCauses || ['Information gap'],
          language,
        }),
      });

      if (isSignedIn) {
        const saved = await saveSolutionBlueprint(res.solution);
        setActiveSolution(saved);
      } else {
        setActiveSolution({
          ...res.solution,
          id: `local_${Date.now()}`,
          userId: 'guest',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Solution generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const tierTitle = (lvl: string) => {
    if (lvl === 'simple') return 'Level 1: Simple Practical Solution';
    if (lvl === 'technology_based') return 'Level 2: Technology-Based Solution';
    return 'Level 3: Innovative Solution';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'AI தீர்வு உருவாக்கி (3 நிலைகள்)' : 'AI 3-Tier Solution Generator'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          Generate Simple, Technology-Based, and Innovative agricultural solutions with technical implementation plans, feasibility, and honest limitations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleGenerate}
            className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4 text-sm"
          >
            <h2 className="text-base font-semibold text-[#18221C]">Select Target Problem</h2>

            {problems.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                  From Problem Intelligence
                </label>
                <select
                  value={selectedProblemId}
                  onChange={(e) => handleProblemSelect(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
                >
                  {problems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} (Score {p.priorityScore})
                    </option>
                  ))}
                  <option value="custom">Custom Problem Statement...</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Problem Title</label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Unexpected rain washing away newly applied fertilizer"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Supporting Context</label>
              <textarea
                rows={3}
                value={customEvidence}
                onChange={(e) => setCustomEvidence(e.target.value)}
                placeholder="Add district, crop, and farmer interview context..."
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>

            {error && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {!isSignedIn && (
              <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-2.5 text-xs text-[#4E5D53] flex items-center justify-between gap-2">
                <span>Sign in to save blueprints to Firestore.</span>
                <button type="button" onClick={onSignIn} className="font-semibold text-[#1B5E3A] underline cursor-pointer">
                  Sign In
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? 'Generating 3-Tier Blueprint...' : 'Generate & Save Solutions'}
            </button>
          </form>

          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Saved Solution Blueprints ({solutions.length})
            </h3>
            {solutions.length === 0 ? (
              <p className="text-xs text-[#5E6E63]">No saved solutions yet.</p>
            ) : (
              <div className="divide-y divide-[#ECEFE8]">
                {solutions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSolution(s)}
                    className={`w-full py-2.5 text-left text-xs cursor-pointer ${
                      activeSolution?.id === s.id ? 'text-[#1B5E3A] font-semibold' : 'text-[#18221C]'
                    }`}
                  >
                    <p className="truncate">{s.problemTitle}</p>
                    <p className="text-[11px] text-[#5E6E63] font-mono-num mt-0.5">
                      {formatTimestamp(s.timestamp)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="lg:col-span-8">
          {activeSolution ? (
            <section className="space-y-4">
              <div className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#5E6E63]">
                  <span>{activeSolution.source}</span>
                  <span className="font-mono-num">{formatTimestamp(activeSolution.timestamp)}</span>
                </div>
                <h2 className="text-xl font-bold text-[#18221C] flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-[#1B5E3A]" />
                  {activeSolution.problemTitle}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#ECEFE8] text-xs">
                  <div>
                    <p className="font-semibold text-[#18221C]">Problem Statement</p>
                    <p className="mt-1 text-[#4E5D53] leading-relaxed">{activeSolution.problemStatement}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#18221C]">Root Cause</p>
                    <p className="mt-1 text-[#4E5D53] leading-relaxed">{activeSolution.rootCause}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#18221C]">Target Users</p>
                    <p className="mt-1 text-[#4E5D53] leading-relaxed">{activeSolution.targetUsers}</p>
                  </div>
                </div>
              </div>

              {activeSolution.tiers.map((tier, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3 text-sm"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ECEFE8] pb-2.5">
                    <h3 className="font-bold text-[#18221C]">
                      {tierTitle(tier.level)}: {tier.title}
                    </h3>
                    <span className="text-xs font-medium text-[#1B5E3A]">
                      Feasibility: {tier.feasibility}
                    </span>
                  </div>
                  <p className="text-[#18221C] leading-relaxed">{tier.proposedSolution}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#18221C]">Technical Implementation</p>
                      <p className="mt-1 text-[#4E5D53]">{tier.technicalImplementation}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#15803D]">Expected Benefit</p>
                      <p className="mt-1 text-[#4E5D53]">{tier.expectedBenefit}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#92400E]">Honest Limitations</p>
                      <p className="mt-1 text-[#4E5D53]">{tier.limitations}</p>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          ) : (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
              Pick a prioritized problem on the left and click <strong>Generate & Save Solutions</strong> to build Simple, Technology-Based, and Innovative blueprints.
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
