import React, { useState } from 'react';
import { CheckCircle2, Database, LogIn, Play, Trash2, X } from 'lucide-react';
import { clearFirestoreDemoData, seedFirestoreDemoData } from '../lib/firestoreStore';
import type { NavModuleId } from '../types';

interface DemoWalkthroughDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (module: NavModuleId) => void;
  includeSampleDemo: boolean;
  onToggleSampleDemo: (val: boolean) => void;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const DEMO_STEPS: Array<{ step: number; label: string; module: NavModuleId; detail: string }> = [
  { step: 1, label: 'Select Tamil Nadu District', module: 'dashboard', detail: 'Choose any of the 38 TN districts from the top bar selector.' },
  { step: 2, label: 'Mark Farm & Boundary on Map', module: 'map', detail: 'Click map to drop pin, draw boundary for approx. acres, and save to Firestore.' },
  { step: 3, label: 'Inspect Live Weather', module: 'weather', detail: 'Verify live Open-Meteo temperature, humidity, wind, and 7-day forecast.' },
  { step: 4, label: 'Review Rain Alerts', module: 'weather', detail: 'Check deterministic bilingual English/Tamil rain and weather alerts.' },
  { step: 5, label: 'Compare Market Prices', module: 'markets', detail: 'Inspect official Uzhavar links, farmer quotes, or Sample Demo comparison.' },
  { step: 6, label: 'Explore Land & Soil Info', module: 'land', detail: 'Review TNAU agro-climatic zone & save manual farm soil details.' },
  { step: 7, label: 'Upload Crop / Soil Photo', module: 'photo-ai', detail: 'Use your own image or click a clearly labelled Demo Sample Photo.' },
  { step: 8, label: 'Run Gemini Vision Analysis', module: 'photo-ai', detail: 'Review observations, symptoms, next steps, and soil lab-test disclaimer.' },
  { step: 9, label: 'Add Farmer Interview', module: 'empathy', detail: 'Record an authentic farmer interview or inspect labelled demo interviews.' },
  { step: 10, label: 'Generate Empathy Map', module: 'empathy', detail: 'Synthesize THINKS / FEELS / SAYS / DOES with evidence labels.' },
  { step: 11, label: 'Run Problem Intelligence', module: 'problems', detail: 'Score real problems using transparent weighted Firestore priority formula.' },
  { step: 12, label: 'Generate 3-Tier Solutions', module: 'solutions', detail: 'Create Simple, Tech-Based, and Innovative blueprints with limitations.' },
  { step: 13, label: 'Verify Firebase & API Status', module: 'settings', detail: 'Run live API probes and inspect real-time Cloud Firestore collections.' },
  { step: 14, label: 'Export 6-Page Hackathon PDF', module: 'reports', detail: 'Download full 6-page report + copy Page 6 NotebookLM source.' },
];

export const DemoWalkthroughDrawer: React.FC<DemoWalkthroughDrawerProps> = ({
  open,
  onClose,
  onNavigate,
  includeSampleDemo,
  onToggleSampleDemo,
  isSignedIn,
  onSignIn,
}) => {
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleSeed = async () => {
    if (!isSignedIn) {
      setNotice('Please sign in with Google first to seed Sample Demo records in Firestore.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const seededCount = await seedFirestoreDemoData();
      onToggleSampleDemo(true);
      setNotice(`Loaded ${seededCount} clearly labelled Sample Demo records in Firestore (tagged isSample: true).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to seed sample data.');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (!isSignedIn) {
      setNotice('Please sign in with Google first to clear Sample Demo records.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const removedCount = await clearFirestoreDemoData();
      onToggleSampleDemo(false);
      setNotice(`Cleared ${removedCount} Sample Demo records from Firestore. Live user data untouched.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to clear sample data.');
    } finally {
      setBusy(false);
    }
  };

  const handleJump = (step: number, module: NavModuleId) => {
    setCompletedSteps((prev) => (prev.includes(step) ? prev : [...prev, step]));
    onNavigate(module);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <aside className="w-full max-w-md bg-white h-full border-l border-[#E4E7DF] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#18221C]">Hackathon Live Demo Mode</h2>
            <p className="text-xs text-[#5E6E63]">14-Step Judge Walkthrough · Firestore Sample Isolation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo panel"
            className="p-1.5 rounded-lg text-[#5E6E63] hover:bg-[#F2F4EE] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sample Data Controls */}
        <div className="p-4 border-b border-[#E4E7DF] bg-[#FAFBFA] space-y-2.5 text-xs">
          <p className="text-[#4E5D53] leading-relaxed">
            Live weather, geocoding, radar, and Gemini AI always run real requests. Optionally load clearly labelled <strong>Sample Demo Data</strong> (markets, interviews, reports) into your Firestore workspace for live judging—never mixed silently with real data.
          </p>

          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-2 font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign in with Google to Seed / Clear Firestore Demo Data
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSeed}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-2 font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
              >
                <Database className="h-3.5 w-3.5" />
                {busy ? 'Working...' : 'Load Sample Demo Dataset'}
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Sample Data
              </button>
            </div>
          )}

          <label className="inline-flex items-center gap-2 pt-1 cursor-pointer text-[#18221C]">
            <input
              type="checkbox"
              checked={includeSampleDemo}
              onChange={(e) => onToggleSampleDemo(e.target.checked)}
              className="accent-[#1B5E3A]"
            />
            <span>Show Sample Demo Records in Market Comparison</span>
          </label>
          {notice && <p className="text-[#15803D] font-medium">{notice}</p>}
        </div>

        {/* 14-Step Checklist */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#ECEFE8] p-4">
          {DEMO_STEPS.map((item) => {
            const done = completedSteps.includes(item.step);
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => handleJump(item.step, item.module)}
                className="w-full py-3 text-left flex items-start gap-3 hover:bg-[#F7F8F5] px-2 rounded-lg transition-colors cursor-pointer"
              >
                <span className="mt-0.5 shrink-0 text-[#1B5E3A]">
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#18221C]">
                    {String(item.step).padStart(2, '0')}. {item.label}
                  </p>
                  <p className="text-[11px] text-[#5E6E63] mt-0.5 leading-snug">{item.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
