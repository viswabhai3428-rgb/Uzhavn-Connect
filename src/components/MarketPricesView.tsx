import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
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
import { t } from '../data/i18n';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveMarketPrice } from '../lib/firestoreStore';
import type { Language, MarketPriceRecord } from '../types';

interface MarketPricesViewProps {
  language: Language;
  selectedDistrict: string;
  includeSampleDemo: boolean;
  storedMarketPrices: MarketPriceRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const MarketPricesView: React.FC<MarketPricesViewProps> = ({
  language,
  selectedDistrict,
  includeSampleDemo,
  storedMarketPrices,
  isSignedIn,
  onSignIn,
}) => {
  const [filterDistrict, setFilterDistrict] = useState<string>('');
  const [filterCrop, setFilterCrop] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [liveMessage, setLiveMessage] = useState<string | null>(null);
  const [liveRecords, setLiveRecords] = useState<MarketPriceRecord[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);

  // Manual Farmer Entry State
  const [showAddForm, setShowAddForm] = useState(false);
  const [formCrop, setFormCrop] = useState('Paddy');
  const [formVariety, setFormVariety] = useState('');
  const [formDistrict, setFormDistrict] = useState(selectedDistrict);
  const [formMarket, setFormMarket] = useState(`${selectedDistrict} Regulated Market`);
  const [formMin, setFormMin] = useState('');
  const [formMax, setFormMax] = useState('');
  const [formModal, setFormModal] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // AI Market Comparison
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiInsight, setAiInsight] = useState<{
    summary: string;
    highestMarketInsight: string;
    spreadAnalysis: string;
    cautionNote: string;
  } | null>(null);

  const loadMarkets = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterDistrict) qs.set('district', filterDistrict);
      if (filterCrop) qs.set('crop', filterCrop);

      const res = await apiRequest<{
        liveApiAvailable: boolean;
        liveApiMessage: string | null;
        liveRecords: MarketPriceRecord[];
        fetchedAt: string;
      }>(`/api/markets/live?${qs.toString()}`);

      setLiveAvailable(res.liveApiAvailable);
      setLiveMessage(res.liveApiMessage);
      setLiveRecords(res.liveRecords || []);
      setFetchedAt(res.fetchedAt);
    } catch (err) {
      setLiveMessage(err instanceof Error ? err.message : 'Unable to reach market endpoint.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMarkets();
  }, [filterDistrict, filterCrop]);

  const filteredStored = storedMarketPrices.filter((m) => {
    if (!includeSampleDemo && m.isSample) return false;
    if (filterDistrict && m.district.toLowerCase() !== filterDistrict.toLowerCase()) return false;
    if (filterCrop && m.crop.toLowerCase() !== filterCrop.toLowerCase()) return false;
    return true;
  });

  const records = [...liveRecords, ...filteredStored];

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formModal) return;
    if (!isSignedIn) {
      setFormError('Please sign in with Google to save verified local market entries to Firestore.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await saveMarketPrice({
        crop: formCrop,
        variety: formVariety || 'Standard',
        district: formDistrict,
        market: formMarket,
        minPrice: Number(formMin || formModal),
        maxPrice: Number(formMax || formModal),
        modalPrice: Number(formModal),
        date: formDate,
      });
      setFormMin('');
      setFormMax('');
      setFormModal('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save market price.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiCompare = async () => {
    if (records.length === 0) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{
        analysis: {
          summary: string;
          highestMarketInsight: string;
          spreadAnalysis: string;
          cautionNote: string;
        };
      }>('/api/markets/ai-compare', {
        method: 'POST',
        body: JSON.stringify({
          crop: filterCrop || records[0].crop,
          district: filterDistrict || 'Tamil Nadu',
          records: records.slice(0, 12),
          language,
        }),
      });
      setAiInsight(res.analysis);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI comparison failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const sortedByModal = [...records].sort((a, b) => b.modalPrice - a.modalPrice);
  const highest = sortedByModal[0] || null;
  const lowest = sortedByModal[sortedByModal.length - 1] || null;

  const chartData = records.slice(0, 8).map((r) => ({
    label: `${r.market.split(' ')[0]} (${r.crop})`,
    min: r.minPrice,
    modal: r.modalPrice,
    max: r.maxPrice,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'உழவர் சந்தை & வேளாண் சந்தை விலைகள்' : 'Uzhavar & Agricultural Market Prices'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'அதிகாரப்பூர்வ தமிழ்நாடு உழவர் / Agmarknet தள இணைப்புகள் மற்றும் சந்தை விலை ஒப்பீடு.'
              : 'Transparent Tamil Nadu agricultural market comparison with official Uzhavar/Agmarknet links and farmer-verified quotes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="https://www.tnagmark.tn.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap"
          >
            Official TN Uzhavar / TNAgmark
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="https://agmarknet.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap"
          >
            Agmarknet Portal
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            onClick={() => setShowAddForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Local Mandi Price
          </button>
        </div>
      </div>

      {/* Honest API Integration Transparency Banner */}
      <div
        className={`rounded-xl border p-4 text-xs leading-relaxed ${
          liveAvailable
            ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
            : 'border-[#E4E7DF] bg-[#FAFBFA] text-[#4E5D53]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#18221C]">
            {liveAvailable
              ? 'Live Agmarknet / data.gov.in API Connected'
              : 'Integration Notice: Official Uzhavar App & Live Agmarknet Feed'}
          </span>
          {fetchedAt && (
            <span className="font-mono-num">Checked: {formatTimestamp(fetchedAt)}</span>
          )}
        </div>
        <p className="mt-1">
          {liveAvailable
            ? 'Showing live daily commodity quotes from data.gov.in Agmarknet API for Tamil Nadu.'
            : liveMessage ||
              'Tamil Nadu Uzhavar/Uzhavan does not publish an unauthenticated public JSON API, and DATA_GOV_IN_API_KEY is not configured in this environment. We never scrape protected portals or fabricate live prices. Use the official portal links above, log verified local market prices below, or enable Demo Walkthrough Sample Data to inspect the comparison charts.'}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-[#E4E7DF] bg-white p-4 flex flex-wrap items-center gap-3">
        <select
          value={filterDistrict}
          onChange={(e) => setFilterDistrict(e.target.value)}
          className="rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm text-[#18221C]"
        >
          <option value="">All Tamil Nadu Districts</option>
          {TAMIL_NADU_DISTRICTS.map((d) => (
            <option key={d.name} value={d.name}>
              {d.name} ({d.tamilName})
            </option>
          ))}
        </select>

        <select
          value={filterCrop}
          onChange={(e) => setFilterCrop(e.target.value)}
          className="rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm text-[#18221C]"
        >
          <option value="">All Crops</option>
          {COMMON_TN_CROPS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <button
          onClick={loadMarkets}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#ECEFE8] whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>

        {records.length > 0 && (
          <button
            onClick={handleAiCompare}
            disabled={aiLoading}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiLoading ? 'Analyzing Prices...' : 'AI Market Comparison'}
          </button>
        )}
      </div>

      {/* Add Farmer-Submitted Market Entry Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddEntry}
          className="rounded-xl border border-[#D4DAD0] bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#18221C]">
            Submit Observed Local Market / Uzhavar Sandhai Price
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Crop</label>
              <select
                value={formCrop}
                onChange={(e) => setFormCrop(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              >
                {COMMON_TN_CROPS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Variety</label>
              <input
                type="text"
                value={formVariety}
                onChange={(e) => setFormVariety(e.target.value)}
                placeholder="e.g., Ponni / ADT-37"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">District</label>
              <select
                value={formDistrict}
                onChange={(e) => setFormDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Market Name</label>
              <input
                type="text"
                required
                value={formMarket}
                onChange={(e) => setFormMarket(e.target.value)}
                placeholder="e.g., Villupuram Regulated Market"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Min Price (₹ / Quintal)</label>
              <input
                type="number"
                value={formMin}
                onChange={(e) => setFormMin(e.target.value)}
                placeholder="2000"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Max Price (₹ / Quintal)</label>
              <input
                type="number"
                value={formMax}
                onChange={(e) => setFormMax(e.target.value)}
                placeholder="2400"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Modal Price (₹ / Quintal) *</label>
              <input
                type="number"
                required
                value={formModal}
                onChange={(e) => setFormModal(e.target.value)}
                placeholder="2250"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5E6E63] mb-1">Date</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
          </div>
          {formError && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] flex items-center justify-between gap-2">
              <span>{formError}</span>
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
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Market Price'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-[#D4DAD0] px-4 py-2 text-xs font-semibold text-[#4E5D53] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* AI Market Insight Result */}
      {aiError && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
          {aiError}
        </div>
      )}
      {aiInsight && (
        <section className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#14532D] flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4" /> AI Market Comparison Analysis
            </h3>
            <span className="text-xs text-[#166534]">AI Interpretation · No Future Price Guarantee</span>
          </div>
          <p className="text-[#18221C]">{aiInsight.summary}</p>
          <p className="text-xs text-[#14532D]">
            <strong>Highest Available Market:</strong> {aiInsight.highestMarketInsight}
          </p>
          <p className="text-xs text-[#14532D]">
            <strong>Price Spread:</strong> {aiInsight.spreadAnalysis}
          </p>
          <p className="text-xs text-[#5E6E63] pt-1 border-t border-[#BBF7D0]">
            {aiInsight.cautionNote}
          </p>
        </section>
      )}

      {/* Highest vs Lowest Comparison Strip + Price Chart */}
      {records.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-5">
              <p className="text-xs text-[#5E6E63]">Highest Modal Price Market</p>
              <p className="mt-1.5 text-xl font-bold font-mono-num text-[#15803D]">
                ₹{highest?.modalPrice.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-normal text-[#5E6E63]">{highest?.unit}</span>
              </p>
              <p className="mt-1 text-xs text-[#18221C] font-medium">
                {highest?.market} ({highest?.district}) · {highest?.crop}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-5">
              <p className="text-xs text-[#5E6E63]">Lowest Modal Price Market</p>
              <p className="mt-1.5 text-xl font-bold font-mono-num text-[#B45309]">
                ₹{lowest?.modalPrice.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-normal text-[#5E6E63]">{lowest?.unit}</span>
              </p>
              <p className="mt-1 text-xs text-[#18221C] font-medium">
                {lowest?.market} ({lowest?.district}) · {lowest?.crop}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-5">
              <p className="text-xs text-[#5E6E63]">Records Displayed</p>
              <p className="mt-1.5 text-xl font-bold font-mono-num text-[#18221C]">
                {records.length}
              </p>
              <p className="mt-1 text-xs text-[#5E6E63]">
                {records.filter((r) => r.isSample).length} Sample Demo ·{' '}
                {records.filter((r) => !r.isSample).length} Live / Farmer Entries
              </p>
            </div>
          </div>

          {/* Comparison Chart */}
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#18221C] mb-1">
              Market Price Comparison (Min / Modal / Max — INR per Quintal)
            </h3>
            <p className="text-xs text-[#5E6E63] mb-4">
              {records.some((r) => r.isSample)
                ? 'Includes clearly labelled Sample Demo records from Walkthrough Mode.'
                : 'Based strictly on live API and farmer-submitted mandi records.'}
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEFE8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5E6E63' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E6E63' }} />
                  <Tooltip />
                  <Bar dataKey="min" name="Min ₹" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="modal" name="Modal ₹" fill="#1B5E3A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="max" name="Max ₹" fill="#B45309" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Detailed Market Price Table */}
          <section className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7DF] bg-[#FAFBFA] text-xs text-[#5E6E63]">
                    <th className="px-4 py-3 font-medium">Crop / Variety</th>
                    <th className="px-4 py-3 font-medium">Market / District</th>
                    <th className="px-4 py-3 font-medium text-right">Min (₹)</th>
                    <th className="px-4 py-3 font-medium text-right">Modal (₹)</th>
                    <th className="px-4 py-3 font-medium text-right">Max (₹)</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Source & Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAFBFA]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#18221C]">{r.crop}</div>
                        <div className="text-xs text-[#5E6E63]">{r.variety}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#18221C]">{r.market}</div>
                        <div className="text-xs text-[#5E6E63]">{r.district}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#4E5D53]">
                        {r.minPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-[#18221C]">
                        {r.modalPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#4E5D53]">
                        {r.maxPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-[#5E6E63]">{r.date}</td>
                      <td className="px-4 py-3 text-xs text-[#5E6E63]">
                        <div>{r.source}</div>
                        <div className="text-[11px] font-medium text-[#1B5E3A]">
                          {r.isSample
                            ? 'Sample Demo Data'
                            : r.verificationStatus === 'verified_live'
                            ? 'Verified Live API'
                            : 'Farmer Submitted'}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center space-y-3">
          <p className="text-base font-semibold text-[#18221C]">{t('dataUnavailable', language)}</p>
          <p className="text-sm text-[#5E6E63] max-w-xl mx-auto">
            No live market prices matched your current filter. Click <strong>Log Local Mandi Price</strong> to record today’s verified price from your nearby Uzhavar Sandhai or Regulated Market, or visit official TNAgmark / Agmarknet portals above.
          </p>
        </section>
      )}
    </div>
  );
};
