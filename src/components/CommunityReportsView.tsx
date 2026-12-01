import React, { useState } from 'react';
import { MessageSquarePlus, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { COMMON_TN_CROPS, TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveFarmerReport } from '../lib/firestoreStore';
import type { FarmerReportRecord, FarmerUser, Language } from '../types';

interface CommunityReportsViewProps {
  language: Language;
  selectedDistrict: string;
  reports: FarmerReportRecord[];
  user: FarmerUser | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const REPORT_CATEGORIES: Array<{ value: FarmerReportRecord['category']; label: string }> = [
  { value: 'rain_damage', label: 'Rain Damage / Waterlogging' },
  { value: 'pest_attack', label: 'Pest Attack' },
  { value: 'crop_disease', label: 'Crop Disease' },
  { value: 'water_shortage', label: 'Water Shortage' },
  { value: 'market_price', label: 'Market Price Problem' },
  { value: 'soil_problem', label: 'Soil Problem' },
  { value: 'fertilizer_problem', label: 'Fertilizer Problem' },
  { value: 'other', label: 'Other Agricultural Problem' },
];

export const CommunityReportsView: React.FC<CommunityReportsViewProps> = ({
  language,
  selectedDistrict,
  reports,
  user,
  isSignedIn,
  onSignIn,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FarmerReportRecord['category']>('rain_damage');
  const [district, setDistrict] = useState(selectedDistrict);
  const [village, setVillage] = useState('');
  const [crop, setCrop] = useState('Paddy');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  const [filterDistrict, setFilterDistrict] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiInsights, setAiInsights] = useState<{
    headlineInsight: string;
    keyPatterns: string[];
    affectedDistrictsSummary: string;
    recommendedCommunityAction: string;
    recordCountAnalyzed: number;
  } | null>(null);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onloadend = () => setImageDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    if (!isSignedIn) {
      setSubmitNotice('Please sign in with Google to submit community field reports to Firestore.');
      return;
    }
    setSubmitting(true);
    setSubmitNotice(null);
    try {
      const reporterLabel = user
        ? `${user.name.split(' ')[0]} (${user.district || district})`
        : 'Community Farmer';
      await saveFarmerReport({
        reporterLabel,
        title: title.trim(),
        category,
        district,
        village: village.trim(),
        crop,
        description: description.trim(),
        imageDataUrl,
      });
      setTitle('');
      setVillage('');
      setDescription('');
      setImageDataUrl(undefined);
      setSubmitNotice('Community report saved to Firebase Firestore.');
    } catch (err) {
      setSubmitNotice(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnalyzeReports = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{
        insights: {
          headlineInsight: string;
          keyPatterns: string[];
          affectedDistrictsSummary: string;
          recommendedCommunityAction: string;
        };
        recordCountAnalyzed: number;
      }>('/api/ai/community-insights', {
        method: 'POST',
        body: JSON.stringify({
          reports: reports.map((r) => ({
            category: r.category,
            district: r.district,
            crop: r.crop,
            title: r.title,
            description: r.description,
          })),
          language,
        }),
      });
      setAiInsights({ ...res.insights, recordCountAnalyzed: res.recordCountAnalyzed });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to analyze reports.');
    } finally {
      setAiLoading(false);
    }
  };

  const visibleReports = filterDistrict
    ? reports.filter((r) => r.district === filterDistrict)
    : reports;

  // Strictly real counts from DB records
  const categoryCounts = REPORT_CATEGORIES.map((cat) => ({
    name: cat.label.split(' ')[0],
    count: reports.filter((r) => r.category === cat.value).length,
  })).filter((c) => c.count > 0);

  const districtCountsMap = new Map<string, number>();
  const cropCountsMap = new Map<string, number>();
  reports.forEach((r) => {
    districtCountsMap.set(r.district, (districtCountsMap.get(r.district) || 0) + 1);
    cropCountsMap.set(r.crop, (cropCountsMap.get(r.crop) || 0) + 1);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'விவசாயிகள் சமூகம் & பிரச்சனை புகார்கள்' : 'Farmer Community & Problem Reporting'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            Submit field problems with location & photos. All counts and AI insights are computed strictly from stored database records.
          </p>
        </div>

        <button
          onClick={handleAnalyzeReports}
          disabled={aiLoading || reports.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {aiLoading ? 'Synthesizing DB Reports...' : 'AI Community Pattern Analysis'}
        </button>
      </div>

      {/* Real DB Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Total Recorded Reports</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">{reports.length}</p>
          <p className="text-[11px] text-[#5E6E63]">
            {reports.filter((r) => !r.isSample).length} live · {reports.filter((r) => r.isSample).length} sample demo
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Districts Reporting</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {districtCountsMap.size}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Affected Crops Logged</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {cropCountsMap.size}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Active Problem Categories</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {categoryCounts.length}
          </p>
        </div>
      </div>

      {/* AI Pattern Synthesis Output */}
      {aiError && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
          {aiError}
        </div>
      )}
      {aiInsights && (
        <section className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#14532D]">
              AI Community Intelligence ({aiInsights.recordCountAnalyzed} DB Records Analyzed)
            </h2>
            <span className="text-xs text-[#166534]">Grounded strictly in farmer_reports</span>
          </div>
          <p className="font-medium text-[#18221C]">{aiInsights.headlineInsight}</p>
          <ul className="list-disc pl-4 space-y-1 text-xs text-[#14532D]">
            {aiInsights.keyPatterns.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          <p className="text-xs text-[#18221C]">
            <strong>District Breakdown:</strong> {aiInsights.affectedDistrictsSummary}
          </p>
          <p className="text-xs text-[#14532D]">
            <strong>Recommended Action:</strong> {aiInsights.recommendedCommunityAction}
          </p>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submit New Farmer Report Form (5 cols) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4 text-sm"
        >
          <h2 className="text-base font-semibold text-[#18221C] flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-[#1B5E3A]" />
            Report a Farming Problem
          </h2>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FarmerReportRecord['category'])}
              className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
            >
              {REPORT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Problem Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Waterlogging in Samba paddy nursery"
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Village</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Village name"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Affected Crop</label>
            <select
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
            >
              {COMMON_TN_CROPS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">Description *</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, approximate acreage affected, and timing..."
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Optional Field Photo (No personal phone/ID stored)
            </label>
            <input type="file" accept="image/*" onChange={handlePhoto} className="text-xs text-[#4E5D53]" />
          </div>

          {submitNotice && (
            <div className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span>{submitNotice}</span>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Submitting Report...' : 'Submit Community Report'}
          </button>
        </form>

        {/* Right: Category Chart + Reports Feed (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {categoryCounts.length > 0 && (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#18221C] mb-3">
                Recorded Problems by Category (Actual DB Counts)
              </h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryCounts}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECEFE8" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5E6E63' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5E6E63' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Reports" fill="#1B5E3A" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18221C]">
                Community Reports ({visibleReports.length})
              </h3>
              <select
                value={filterDistrict}
                onChange={(e) => setFilterDistrict(e.target.value)}
                className="rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Districts</option>
                {Array.from(districtCountsMap.keys()).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {visibleReports.length === 0 ? (
              <p className="text-sm text-[#5E6E63] py-4">
                No farmer reports submitted yet. Submit the first real report on the left, or load Sample Demo Data from Demo Walkthrough to preview community analytics.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEFE8]">
                {visibleReports.map((r) => (
                  <article key={r.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[#18221C]">{r.title}</h4>
                      <span className="text-xs font-mono-num text-[#5E6E63]">{r.date}</span>
                    </div>
                    <p className="text-xs text-[#5E6E63]">
                      {r.district}
                      {r.village ? `, ${r.village}` : ''} · {r.crop} ·{' '}
                      {REPORT_CATEGORIES.find((c) => c.value === r.category)?.label || r.category} ·{' '}
                      {r.reporterLabel}
                      {r.isSample ? ' · Sample Demo Data' : ''}
                    </p>
                    <p className="text-sm text-[#4E5D53] leading-relaxed">{r.description}</p>
                    {r.imageDataUrl && (
                      <img
                        src={r.imageDataUrl}
                        alt={r.title}
                        className="mt-2 max-h-40 rounded-lg border border-[#E4E7DF] object-cover"
                      />
                    )}
                    <p className="text-[11px] text-[#76857B]">
                      Logged: {formatTimestamp(r.timestamp)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
