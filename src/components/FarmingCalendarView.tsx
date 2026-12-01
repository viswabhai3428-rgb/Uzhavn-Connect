import React, { useState } from 'react';
import { CalendarDays, CheckSquare, Plus, Sparkles, Square } from 'lucide-react';
import { COMMON_TN_CROPS, TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { saveFarmingCalendar, updateCalendarTasks } from '../lib/firestoreStore';
import type { CalendarTask, FarmingCalendarRecord, Language, WeatherPayload } from '../types';

interface FarmingCalendarViewProps {
  language: Language;
  selectedDistrict: string;
  weather: WeatherPayload | null;
  calendars: FarmingCalendarRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

const STAGE_LABELS: Record<CalendarTask['stage'], string> = {
  sowing: 'Sowing',
  irrigation: 'Irrigation',
  fertilizer: 'Fertilizer',
  inspection: 'Crop Inspection',
  pest_monitoring: 'Pest Monitoring',
  harvesting: 'Harvesting',
};

export const FarmingCalendarView: React.FC<FarmingCalendarViewProps> = ({
  language,
  selectedDistrict,
  weather,
  calendars,
  isSignedIn,
  onSignIn,
}) => {
  const [crop, setCrop] = useState('Paddy');
  const [district, setDistrict] = useState(selectedDistrict);
  const [sowingDate, setSowingDate] = useState(new Date().toISOString().slice(0, 10));
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(calendars[0]?.id || null);
  const [localCalendar, setLocalCalendar] = useState<FarmingCalendarRecord | null>(null);

  // Custom Reminder Form
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [remStage, setRemStage] = useState<CalendarTask['stage']>('inspection');

  const activeCalendar =
    calendars.find((c) => c.id === activeId) || calendars[0] || localCalendar || null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const weatherSummary = weather
        ? `${weather.current.temperatureC}°C, 7-day rain ${weather.daily
            .reduce((s, d) => s + d.precipitationSumMm, 0)
            .toFixed(1)} mm`
        : 'Live weather unavailable';

      const res = await apiRequest<{
        tasks: CalendarTask[];
        source: string;
        timestamp: string;
      }>('/api/ai/farming-calendar', {
        method: 'POST',
        body: JSON.stringify({
          crop,
          district,
          sowingDate,
          weatherSummary,
          language,
        }),
      });

      if (isSignedIn) {
        const saved = await saveFarmingCalendar({
          crop,
          district,
          sowingDate,
          tasks: res.tasks,
          source: res.source,
        });
        setActiveId(saved.id);
        setLocalCalendar(null);
      } else {
        setLocalCalendar({
          id: `local_${Date.now()}`,
          userId: 'guest',
          crop,
          district,
          sowingDate,
          tasks: res.tasks,
          source: res.source,
          timestamp: res.timestamp,
          isSample: false,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (cal: FarmingCalendarRecord, task: CalendarTask) => {
    const updatedTasks = cal.tasks.map((item) =>
      item.id === task.id ? { ...item, completed: !item.completed } : item
    );
    if (isSignedIn && !cal.id.startsWith('local_')) {
      await updateCalendarTasks(cal.id, updatedTasks);
    } else if (localCalendar) {
      setLocalCalendar({ ...localCalendar, tasks: updatedTasks });
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCalendar || !remTitle.trim()) return;
    const offset = Math.round(
      (new Date(remDate).getTime() - new Date(activeCalendar.sowingDate).getTime()) / 86400000
    );
    const newTask: CalendarTask = {
      id: `tsk_${Date.now()}`,
      dayOffset: Number.isNaN(offset) ? 0 : offset,
      dueDate: remDate,
      stage: remStage,
      title: remTitle.trim(),
      description: 'Custom farmer reminder',
      completed: false,
    };
    const updatedTasks = [...activeCalendar.tasks, newTask];
    if (isSignedIn && !activeCalendar.id.startsWith('local_')) {
      await updateCalendarTasks(activeCalendar.id, updatedTasks);
    } else if (localCalendar) {
      setLocalCalendar({ ...localCalendar, tasks: updatedTasks });
    }
    setRemTitle('');
  };

  const completedCount = activeCalendar
    ? activeCalendar.tasks.filter((t) => t.completed).length
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#18221C]">
          {language === 'ta' ? 'தனிப்பயன் விவசாய நாட்காட்டி' : 'Personalized Farming Calendar'}
        </h1>
        <p className="text-sm text-[#5E6E63] mt-1">
          Generate stage-by-stage sowing, irrigation, fertilizer, inspection, pest monitoring, and harvest schedules factoring in Tamil Nadu weather.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Generator + Saved Calendars List (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleGenerate}
            className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4 text-sm"
          >
            <h2 className="text-base font-semibold text-[#18221C]">Generate Crop Schedule</h2>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Crop</label>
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
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District</label>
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
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Sowing / Transplanting Date</label>
              <input
                type="date"
                value={sowingDate}
                onChange={(e) => setSowingDate(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            {error && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {!isSignedIn && (
              <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-2.5 text-xs text-[#4E5D53] flex items-center justify-between gap-2">
                <span>Sign in to save schedules to Firestore.</span>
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
              {generating ? 'Building Schedule...' : 'Generate Farming Calendar'}
            </button>
          </form>

          <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Saved Calendars ({calendars.length})
            </h3>
            {calendars.length === 0 ? (
              <p className="text-xs text-[#5E6E63]">No crop calendars created yet.</p>
            ) : (
              <div className="divide-y divide-[#ECEFE8]">
                {calendars.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={`w-full py-2.5 text-left text-xs cursor-pointer ${
                      activeCalendar?.id === c.id ? 'text-[#1B5E3A] font-semibold' : 'text-[#18221C]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{c.crop} · {c.district}</span>
                      <span className="font-mono-num text-[#5E6E63]">{c.sowingDate}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Active Calendar Tasks (8 cols) */}
        <div className="lg:col-span-8">
          {activeCalendar ? (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFE8] pb-4">
                <div>
                  <p className="text-xs text-[#5E6E63]">
                    {activeCalendar.district} · Sown{' '}
                    <span className="font-mono-num">{activeCalendar.sowingDate}</span> ·{' '}
                    {formatTimestamp(activeCalendar.timestamp)}
                  </p>
                  <h2 className="text-lg font-bold text-[#18221C] mt-0.5 flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-[#1B5E3A]" />
                    {activeCalendar.crop} Crop Operations Schedule
                  </h2>
                </div>
                <span className="text-xs font-mono-num font-semibold text-[#1B5E3A]">
                  {completedCount} / {activeCalendar.tasks.length} Completed
                </span>
              </div>

              <div className="divide-y divide-[#ECEFE8]">
                {activeCalendar.tasks.map((task) => (
                  <div key={task.id} className="py-3.5 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(activeCalendar, task)}
                      className="mt-0.5 text-[#1B5E3A] cursor-pointer"
                      aria-label="Toggle task completion"
                    >
                      {task.completed ? (
                        <CheckSquare className="h-5 w-5" />
                      ) : (
                        <Square className="h-5 w-5 text-[#76857B]" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p
                          className={`text-sm font-semibold ${
                            task.completed ? 'line-through text-[#76857B]' : 'text-[#18221C]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <span className="text-xs font-mono-num text-[#5E6E63]">
                          Day +{task.dayOffset} · {task.dueDate} · {STAGE_LABELS[task.stage] || task.stage}
                        </span>
                      </div>
                      <p className="text-xs text-[#4E5D53] mt-1 leading-relaxed">{task.description}</p>
                      {task.weatherNote && (
                        <p className="text-[11px] text-[#1B5E3A] mt-1">
                          Weather consideration: {task.weatherNote}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Custom Reminder */}
              <form
                onSubmit={handleAddReminder}
                className="pt-4 border-t border-[#ECEFE8] flex flex-wrap items-center gap-2 text-xs"
              >
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Add custom reminder (e.g., Clean drainage bund)..."
                  className="flex-1 min-w-[200px] rounded-lg border border-[#D4DAD0] px-3 py-2 text-xs"
                />
                <select
                  value={remStage}
                  onChange={(e) => setRemStage(e.target.value as CalendarTask['stage'])}
                  className="rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2"
                >
                  {Object.entries(STAGE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={remDate}
                  onChange={(e) => setRemDate(e.target.value)}
                  className="rounded-lg border border-[#D4DAD0] px-2.5 py-2 font-mono-num"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B5E3A] px-3.5 py-2 font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Reminder
                </button>
              </form>
            </section>
          ) : (
            <section className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center text-sm text-[#5E6E63]">
              Choose your crop and sowing date on the left to generate a personalized Tamil Nadu farming calendar and track completed tasks.
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
