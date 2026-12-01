import React, { useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, FlaskConical, Sparkles, Upload } from 'lucide-react';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { savePhotoAnalysis } from '../lib/firestoreStore';
import type { Language, PhotoAnalysisResult } from '../types';

interface PhotoAnalysisViewProps {
  language: Language;
  selectedDistrict: string;
  analyses: PhotoAnalysisResult[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

const SAMPLE_PHOTOS = [
  {
    label: 'Sample Demo: Paddy Leaf Spots',
    path: '/src/assets/images/sample_paddy_leaf_1795067880841.jpg',
    category: 'crop_disease' as const,
    fileName: 'sample_paddy_leaf_demo.jpg',
  },
  {
    label: 'Sample Demo: Tamil Nadu Red Loamy Soil',
    path: '/src/assets/images/sample_red_soil_1795067880451.jpg',
    category: 'soil' as const,
    fileName: 'sample_red_soil_demo.jpg',
  },
];

async function urlToDataUrl(url: string): Promise<string> {
  const resp = await fetch(url);
  const blob = await resp.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read sample image'));
    reader.readAsDataURL(blob);
  });
}

export const PhotoAnalysisView: React.FC<PhotoAnalysisViewProps> = ({
  language,
  selectedDistrict,
  analyses,
  isSignedIn,
  onSignIn,
}) => {
  const [category, setCategory] = useState<PhotoAnalysisResult['category']>('crop_leaf');
  const [district, setDistrict] = useState(selectedDistrict);
  const [notes, setNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [isSampleImage, setIsSampleImage] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [selectedResult, setSelectedResult] = useState<PhotoAnalysisResult | null>(analyses[0] || null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError('Image size must be under 6 MB.');
      return;
    }
    setError(null);
    setFileName(file.name);
    setIsSampleImage(false);
    const reader = new FileReader();
    reader.onloadend = () => setImageDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleLoadSample = async (sample: (typeof SAMPLE_PHOTOS)[number]) => {
    try {
      setError(null);
      const dataUrl = await urlToDataUrl(sample.path);
      setImageDataUrl(dataUrl);
      setCategory(sample.category);
      setFileName(sample.fileName);
      setIsSampleImage(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample demo photo.');
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageDataUrl) {
      setError('Please upload a field, crop, pest, or soil photograph first.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    setSaveNotice(null);
    try {
      const res = await apiRequest<{
        analysis: Omit<PhotoAnalysisResult, 'id' | 'userId' | 'imageDataUrl'>;
      }>('/api/ai/photo-analysis', {
        method: 'POST',
        body: JSON.stringify({
          imageDataUrl,
          fileName,
          category,
          district,
          notes,
          language,
          isSampleImage,
        }),
      });

      const fullDraft: PhotoAnalysisResult = {
        ...res.analysis,
        id: `local_${Date.now()}`,
        userId: 'guest',
        imageDataUrl,
      };

      if (isSignedIn) {
        const saved = await savePhotoAnalysis({
          ...res.analysis,
          imageDataUrl,
        });
        setSelectedResult(saved);
        setSaveNotice('Saved analysis thumbnail & triage report to Firebase Firestore.');
      } else {
        setSelectedResult(fullDraft);
        setSaveNotice('Analysis complete! Sign in with Google to persist photo history to Firestore.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini Vision analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'AI புகைப்பட ஆய்வு (பயிர், பூச்சி & மண்)' : 'AI Photo Analysis (Gemini Vision)'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          {language === 'ta'
            ? 'இலை, பயிர் நோய், பூச்சி அல்லது மண் புகைப்படத்தைப் பதிவேற்றி நேர்மையான AI வழிகாட்டுதலைப் பெறுங்கள்.'
            : 'Upload crop leaves, plants, pests, fields, or soil photos for structured visual triage powered by server-side Gemini Vision.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Input Form (5 cols) */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18221C]">Upload Agricultural Photo</h2>
            <Camera className="h-4 w-4 text-[#1B5E3A]" />
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Image Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PhotoAnalysisResult['category'])}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-sm"
              >
                <option value="crop_leaf">Crop Leaf</option>
                <option value="plant">Whole Plant</option>
                <option value="crop_disease">Crop Disease</option>
                <option value="pest">Pest / Insect</option>
                <option value="soil">Soil Surface</option>
                <option value="field">Field Overview</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-sm"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* File Dropzone */}
          <label className="block rounded-xl border border-dashed border-[#B8C4B8] bg-[#F7F8F5] p-5 text-center cursor-pointer hover:border-[#1B5E3A] transition-colors">
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {imageDataUrl ? (
              <div className="space-y-2">
                <img
                  src={imageDataUrl}
                  alt="Preview to analyze"
                  className="mx-auto max-h-48 rounded-lg object-contain border border-[#E4E7DF]"
                />
                <p className="text-xs text-[#4E5D53]">
                  {fileName} {isSampleImage ? '· Sample Demo Photo' : '· Uploaded Photo'}
                </p>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <Upload className="h-6 w-6 mx-auto text-[#1B5E3A]" />
                <p className="text-sm font-medium text-[#18221C]">Click to choose a field or crop image</p>
                <p className="text-xs text-[#5E6E63]">JPEG, PNG, or WebP up to 6 MB</p>
              </div>
            )}
          </label>

          {/* Clearly Labelled Demo Sample Buttons */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#5E6E63]">
              Quick test with clearly labelled Hackathon Demo Sample Photos:
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PHOTOS.map((sp) => (
                <button
                  key={sp.fileName}
                  type="button"
                  onClick={() => handleLoadSample(sp)}
                  className="rounded-lg border border-[#D4DAD0] bg-[#FAFBFA] px-2.5 py-1.5 text-xs font-medium text-[#18221C] hover:border-[#1B5E3A] cursor-pointer"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Optional Field Notes (Age of crop, recent rain, sprays)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., 45-day Samba paddy after 2 overcast mornings"
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
            />
          </div>

          {category === 'soil' && (
            <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#78350F] flex items-start gap-2">
              <FlaskConical className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Soil photo analysis describes visible texture and surface appearance only. Exact pH, N, P, K, and moisture % require official laboratory soil testing.
              </span>
            </div>
          )}

          {error && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          {saveNotice && (
            <div className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span>{saveNotice}</span>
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
            disabled={analyzing || !imageDataUrl}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {analyzing ? 'Analyzing with Gemini Vision...' : 'Run AI Photo Analysis'}
          </button>
        </form>

        {/* Diagnostic Results Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {selectedResult ? (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#ECEFE8] pb-4">
                <div>
                  <p className="text-xs text-[#5E6E63]">
                    {selectedResult.category.replace('_', ' ')} · {selectedResult.district} ·{' '}
                    <span className="font-mono-num">{formatTimestamp(selectedResult.timestamp)}</span>
                    {selectedResult.isSample ? ' · Sample Demo Photo' : ''}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-[#18221C]">
                    {selectedResult.possibleDiseaseOrPest}
                  </h2>
                  <p className="text-sm text-[#4E5D53] mt-0.5">
                    Possible Subject / Crop: <strong className="text-[#18221C]">{selectedResult.possibleCrop}</strong> · Confidence:{' '}
                    <strong className="text-[#1B5E3A]">{selectedResult.confidenceLevel}</strong>
                  </p>
                </div>
                <img
                  src={selectedResult.imageDataUrl}
                  alt={selectedResult.possibleCrop}
                  className="h-20 w-24 rounded-lg object-cover border border-[#E4E7DF] shrink-0"
                />
              </div>

              {selectedResult.soilLabTestingNotice && (
                <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#78350F] flex items-start gap-2">
                  <FlaskConical className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{selectedResult.soilLabTestingNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63] mb-1.5">1. Image Observations</h3>
                  <ul className="space-y-1 text-[#18221C] list-disc pl-4">
                    {selectedResult.observations.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63] mb-1.5">2. Visible Symptoms</h3>
                  <ul className="space-y-1 text-[#18221C] list-disc pl-4">
                    {selectedResult.visibleSymptoms.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63] mb-1.5">3. Possible Causes</h3>
                  <ul className="space-y-1 text-[#4E5D53] list-disc pl-4">
                    {selectedResult.possibleCauses.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#5E6E63] mb-1.5">4. Recommended Next Steps</h3>
                  <ul className="space-y-1 text-[#18221C] list-disc pl-4">
                    {selectedResult.recommendedNextSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-[#ECEFE8] text-sm">
                <h3 className="text-xs font-semibold text-[#5E6E63] mb-1.5">5. Prevention Suggestions</h3>
                <ul className="space-y-1 text-[#4E5D53] list-disc pl-4">
                  {selectedResult.preventionSuggestions.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              <div
                className={`rounded-lg border p-3.5 text-xs flex items-start gap-2.5 ${
                  selectedResult.expertConfirmationRecommended
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#7F1D1D]'
                    : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
                }`}
              >
                {selectedResult.expertConfirmationRecommended ? (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">
                    Expert Confirmation:{' '}
                    {selectedResult.expertConfirmationRecommended ? 'Recommended' : 'Optional'}
                  </p>
                  <p className="mt-0.5">{selectedResult.expertConfirmationReason}</p>
                </div>
              </div>

              <p className="text-[11px] text-[#5E6E63] pt-2 border-t border-[#ECEFE8]">
                {selectedResult.disclaimer} · Source: {selectedResult.source}
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
              Upload a crop leaf, pest, field, or soil photo on the left (or pick one of the clearly marked Demo Sample Photos) to generate a structured Gemini Vision triage report.
            </section>
          )}

          {/* Saved Analysis History */}
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Saved Photo Analysis History ({analyses.length})
            </h3>
            {analyses.length === 0 ? (
              <p className="text-xs text-[#5E6E63]">No analyses saved yet.</p>
            ) : (
              <div className="divide-y divide-[#ECEFE8]">
                {analyses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedResult(a)}
                    className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center gap-3 text-left hover:bg-[#FAFBFA] cursor-pointer"
                  >
                    <img
                      src={a.imageDataUrl}
                      alt={a.possibleCrop}
                      className="h-11 w-11 rounded-md object-cover border border-[#E4E7DF] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#18221C] truncate">
                        {a.possibleDiseaseOrPest}
                      </p>
                      <p className="text-[11px] text-[#5E6E63]">
                        {a.possibleCrop} · {a.district} · {formatTimestamp(a.timestamp)}
                        {a.isSample ? ' · Sample Demo' : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
