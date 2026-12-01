import React, { useState } from 'react';
import { Download, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react';
import { COMMON_TN_CROPS, TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import {
  deleteFarmerInterview,
  saveEmpathyMap,
  saveFarmerInterview,
} from '../lib/firestoreStore';
import { exportModuleReportPDF } from '../lib/pdfReport';
import type { EmpathyMapRecord, FarmerInterviewRecord, Language } from '../types';

interface EmpathyMapViewProps {
  language: Language;
  selectedDistrict: string;
  interviews: FarmerInterviewRecord[];
  empathyMaps: EmpathyMapRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const EmpathyMapView: React.FC<EmpathyMapViewProps> = ({
  language,
  selectedDistrict,
  interviews,
  empathyMaps,
  isSignedIn,
  onSignIn,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [farmerNameOrId, setFarmerNameOrId] = useState('');
  const [district, setDistrict] = useState(selectedDistrict);
  const [village, setVillage] = useState('');
  const [farmSizeAcres, setFarmSizeAcres] = useState('2.5');
  const [crop, setCrop] = useState('Paddy');
  const [mainProblem, setMainProblem] = useState('');
  const [dailyChallenges, setDailyChallenges] = useState('');
  const [weatherAndWaterImpact, setWeatherAndWaterImpact] = useState('');
  const [marketExperience, setMarketExperience] = useState('');
  const [informationSources, setInformationSources] = useState('');
  const [hopesAndNeeds, setHopesAndNeeds] = useState('');
  const [saving, setSaving] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [activeMap, setActiveMap] = useState<EmpathyMapRecord | null>(empathyMaps[0] || null);

  const resetForm = () => {
    setEditingId(null);
    setFarmerNameOrId('');
    setDistrict(selectedDistrict);
    setVillage('');
    setFarmSizeAcres('2.5');
    setCrop('Paddy');
    setMainProblem('');
    setDailyChallenges('');
    setWeatherAndWaterImpact('');
    setMarketExperience('');
    setInformationSources('');
    setHopesAndNeeds('');
    setShowForm(false);
  };

  const handleEdit = (iv: FarmerInterviewRecord) => {
    setEditingId(iv.id);
    setFarmerNameOrId(iv.farmerNameOrId);
    setDistrict(iv.district);
    setVillage(iv.village);
    setFarmSizeAcres(String(iv.farmSizeAcres));
    setCrop(iv.crop);
    setMainProblem(iv.mainProblem);
    setDailyChallenges(iv.answers.dailyChallenges);
    setWeatherAndWaterImpact(iv.answers.weatherAndWaterImpact);
    setMarketExperience(iv.answers.marketExperience);
    setInformationSources(iv.answers.informationSources);
    setHopesAndNeeds(iv.answers.hopesAndNeeds);
    setShowForm(true);
  };

  const handleSaveInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerNameOrId.trim() || !mainProblem.trim()) return;
    if (!isSignedIn) {
      setGenError('Please sign in with Google to save farmer interviews to Firebase Firestore.');
      return;
    }
    setSaving(true);
    setGenError(null);
    try {
      await saveFarmerInterview(
        {
          farmerNameOrId: farmerNameOrId.trim(),
          district,
          village: village.trim(),
          farmSizeAcres: Number(farmSizeAcres || 0),
          crop,
          mainProblem: mainProblem.trim(),
          answers: {
            dailyChallenges,
            weatherAndWaterImpact,
            marketExperience,
            informationSources,
            hopesAndNeeds,
          },
        },
        editingId
      );
      resetForm();
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to save interview.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInterview = async (id: string) => {
    if (!isSignedIn) return;
    await deleteFarmerInterview(id);
  };

  const handleGenerateEmpathyMap = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await apiRequest<{
        empathyMap: Omit<EmpathyMapRecord, 'id' | 'userId' | 'timestamp'>;
      }>('/api/ai/empathy-map', {
        method: 'POST',
        body: JSON.stringify({ interviews, language }),
      });

      if (isSignedIn) {
        const saved = await saveEmpathyMap(res.empathyMap);
        setActiveMap(saved);
      } else {
        setActiveMap({
          ...res.empathyMap,
          id: `local_${Date.now()}`,
          userId: 'guest',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Empathy map generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportEmpathyPdf = () => {
    const mapToExport = activeMap || empathyMaps[0];
    if (!mapToExport) return;
    const formatPts = (pts: EmpathyMapRecord['thinks']) =>
      pts
        .map(
          (p) =>
            `- [${p.evidenceType === 'actual_interview' ? 'Actual Interview' : p.evidenceType === 'research_evidence' ? 'Research' : 'AI Interpretation'}] ${p.text} (${p.sourceRef})`
        )
        .join('\n');

    exportModuleReportPDF({
      title: 'Design Thinking Empathy Map Report',
      location: 'Tamil Nadu Farmer Interviews',
      sources: [mapToExport.source],
      sections: [
        { heading: 'Target Users & Cohort', body: mapToExport.targetUsersSummary },
        { heading: '1. THINKS', body: formatPts(mapToExport.thinks) },
        { heading: '2. FEELS', body: formatPts(mapToExport.feels) },
        { heading: '3. SAYS', body: formatPts(mapToExport.says) },
        { heading: '4. DOES', body: formatPts(mapToExport.does) },
        { heading: 'Synthesis Note', body: mapToExport.summaryNote },
      ],
      limitations:
        'Empathy quadrants are derived strictly from recorded interview records in the database. AI interpretations are explicitly tagged separately from direct interview statements.',
    });
  };

  const displayedMap = activeMap || empathyMaps[0] || null;

  const renderQuadrant = (title: string, points: EmpathyMapRecord['thinks']) => (
    <div className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
      <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-2.5">
        <h3 className="text-sm font-bold text-[#18221C]">{title}</h3>
        <span className="text-xs font-mono-num text-[#5E6E63]">{points.length} points</span>
      </div>
      <ul className="space-y-2.5 text-sm">
        {points.map((pt, i) => (
          <li key={i} className="space-y-0.5">
            <p className="text-[#18221C] leading-snug">{pt.text}</p>
            <p className="text-[11px] text-[#5E6E63]">
              <span
                className={
                  pt.evidenceType === 'actual_interview'
                    ? 'font-semibold text-[#15803D]'
                    : pt.evidenceType === 'research_evidence'
                    ? 'font-semibold text-[#1D4ED8]'
                    : 'font-semibold text-[#B45309]'
                }
              >
                {pt.evidenceType === 'actual_interview'
                  ? 'Actual Interview Finding'
                  : pt.evidenceType === 'research_evidence'
                  ? 'Research Evidence'
                  : 'AI Interpretation'}
              </span>{' '}
              · {pt.sourceRef}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'வடிவமைப்பு சிந்தனை & பரிவு வரைபடம்' : 'Design Thinking & Empathy Mapping'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            Collect real farmer interviews (never fabricated) and synthesize an evidence-tagged 4-quadrant Empathy Map.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Farmer Interview
          </button>
          <button
            onClick={handleGenerateEmpathyMap}
            disabled={generating || interviews.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? 'Synthesizing...' : 'Generate Empathy Map'}
          </button>
          {displayedMap && (
            <button
              onClick={handleExportEmpathyPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Interview Form */}
      {showForm && (
        <form
          onSubmit={handleSaveInterview}
          className="rounded-xl border border-[#D4DAD0] bg-white p-6 space-y-4 text-sm"
        >
          <h2 className="text-base font-semibold text-[#18221C]">
            {editingId ? 'Edit Farmer Interview Record' : 'Record New Farmer Interview'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Farmer Name or Anonymous ID *</label>
              <input
                type="text"
                required
                value={farmerNameOrId}
                onChange={(e) => setFarmerNameOrId(e.target.value)}
                placeholder="e.g., Farmer #04 (Anonymous)"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">District *</label>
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
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Village</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Village name"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#4E5D53] mb-1">Acres</label>
                <input
                  type="number"
                  step="0.1"
                  value={farmSizeAcres}
                  onChange={(e) => setFarmSizeAcres(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DAD0] px-2.5 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-[#4E5D53] mb-1">Main Crop</label>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2 py-2"
                >
                  {COMMON_TN_CROPS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#4E5D53] mb-1">Primary Problem Stated by Farmer *</label>
            <input
              type="text"
              required
              value={mainProblem}
              onChange={(e) => setMainProblem(e.target.value)}
              placeholder="Summarize the farmer's primary challenge in their own words"
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Daily Field Challenges</label>
              <textarea
                rows={2}
                value={dailyChallenges}
                onChange={(e) => setDailyChallenges(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Weather & Water Impact</label>
              <textarea
                rows={2}
                value={weatherAndWaterImpact}
                onChange={(e) => setWeatherAndWaterImpact(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Market & Price Experience</label>
              <textarea
                rows={2}
                value={marketExperience}
                onChange={(e) => setMarketExperience(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#4E5D53] mb-1">Current Information Sources & Needs</label>
              <textarea
                rows={2}
                value={informationSources}
                onChange={(e) => setInformationSources(e.target.value)}
                placeholder="Who do they trust today?"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#4E5D53] mb-1">What the Farmer Hopes For / Needs Most</label>
            <textarea
              rows={2}
              value={hopesAndNeeds}
              onChange={(e) => setHopesAndNeeds(e.target.value)}
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Update Interview' : 'Save Interview'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-[#D4DAD0] px-4 py-2 text-xs font-semibold text-[#4E5D53] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {genError && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] flex items-center justify-between gap-2">
          <span>{genError}</span>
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

      {/* 4-Quadrant Empathy Map Display */}
      {displayedMap ? (
        <section className="space-y-4">
          <div className="rounded-xl border border-[#E4E7DF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#18221C]">{displayedMap.title}</h2>
                <p className="text-xs text-[#5E6E63] mt-0.5">
                  {displayedMap.source} · {formatTimestamp(displayedMap.timestamp)}
                  {displayedMap.isSample ? ' · Generated from Sample Demo Interviews' : ''}
                </p>
              </div>
              <span className="text-xs font-mono-num text-[#1B5E3A] font-semibold">
                {displayedMap.interviewCount} Interviews Synthesized
              </span>
            </div>
            <p className="mt-2.5 text-sm text-[#4E5D53]">{displayedMap.targetUsersSummary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {renderQuadrant('1. THINKS', displayedMap.thinks)}
            {renderQuadrant('2. FEELS', displayedMap.feels)}
            {renderQuadrant('3. SAYS', displayedMap.says)}
            {renderQuadrant('4. DOES', displayedMap.does)}
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-[#E4E7DF] bg-white p-6 text-sm text-[#5E6E63]">
          No empathy map generated yet. Record farmer interviews below (or load the Demo Walkthrough sample interviews) and click <strong>Generate Empathy Map</strong>.
        </section>
      )}

      {/* Recorded Farmer Interviews Table / Cards */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#18221C]">
            Recorded Farmer Interviews ({interviews.length})
          </h2>
          <span className="text-xs text-[#5E6E63]">Collection: farmer_interviews</span>
        </div>

        {interviews.length === 0 ? (
          <p className="text-sm text-[#5E6E63]">
            No interviews recorded yet. Click <strong>Add Farmer Interview</strong> to log authentic field conversations.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEFE8]">
            {interviews.map((iv) => (
              <div key={iv.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#18221C]">
                      {iv.farmerNameOrId}{' '}
                      <span className="font-normal text-[#5E6E63]">
                        · {iv.district}
                        {iv.village ? `, ${iv.village}` : ''} · {iv.farmSizeAcres} ac · {iv.crop}
                        {iv.isSample ? ' · Sample Demo Interview' : ''}
                      </span>
                    </h3>
                    <p className="text-sm font-medium text-[#1B5E3A] mt-0.5">{iv.mainProblem}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(iv)}
                      className="p-1.5 text-[#5E6E63] hover:text-[#18221C] cursor-pointer"
                      aria-label="Edit interview"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteInterview(iv.id)}
                      className="p-1.5 text-[#5E6E63] hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Delete interview"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-[#4E5D53]">
                  {iv.answers.dailyChallenges && (
                    <p><strong>Daily Challenges:</strong> {iv.answers.dailyChallenges}</p>
                  )}
                  {iv.answers.weatherAndWaterImpact && (
                    <p><strong>Weather/Water:</strong> {iv.answers.weatherAndWaterImpact}</p>
                  )}
                  {iv.answers.marketExperience && (
                    <p><strong>Market:</strong> {iv.answers.marketExperience}</p>
                  )}
                  {iv.answers.hopesAndNeeds && (
                    <p><strong>Needs:</strong> {iv.answers.hopesAndNeeds}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
