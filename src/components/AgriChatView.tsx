import React, { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, Sparkles, User, Zap } from 'lucide-react';
import { getDistrictByName } from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import type {
  AgriChatMessage,
  FarmLocationRecord,
  LandSoilProfile,
  Language,
  WeatherPayload,
} from '../types';

interface AgriChatViewProps {
  language: Language;
  selectedDistrict: string;
  activeFarm: FarmLocationRecord | null;
  latestSoilProfile: LandSoilProfile | null;
  weather: WeatherPayload | null;
}

const QUICK_PROMPTS: Record<Language, string[]> = {
  en: [
    'Given today’s weather in my district, should I irrigate or wait?',
    'What Samba season crops suit Red Loamy soil with moderate borewell water?',
    'How do I collect a soil sample for a Tamil Nadu Soil Health Card lab test?',
    'What preventive steps reduce bacterial leaf blight during humid paddy weather?',
  ],
  ta: [
    'என் மாவட்டத்தின் இன்றைய வானிலைக்கு நீர்ப்பாசனம் செய்யலாமா அல்லது காத்திருக்கலாமா?',
    'செம்மண் நிலத்திற்கு மிதமான ஆழ்துளைக் கிணறு நீரில் சம்பா பருவத்தில் எந்த பயிர் சிறந்தது?',
    'தமிழ்நாடு மண் வள அட்டை பரிசோதனைக்கு மண் மாதிரி எடுப்பது எப்படி?',
    'ஈரப்பதம் அதிகமான நேரத்தில் நெல் இலைக்கருகல் நோயைத் தடுக்க என்ன செய்ய வேண்டும்?',
  ],
};

export const AgriChatView: React.FC<AgriChatViewProps> = ({
  language,
  selectedDistrict,
  activeFarm,
  latestSoilProfile,
  weather,
}) => {
  const [messages, setMessages] = useState<AgriChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [fastMode, setFastMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const distInfo = getDistrictByName(selectedDistrict);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const weatherSummary = weather
    ? `${weather.current.temperatureC.toFixed(1)}°C, ${weather.current.humidityPct}% humidity, wind ${weather.current.windSpeedKmh.toFixed(1)} km/h, current rain ${weather.current.rainMm.toFixed(1)} mm, 7-day forecast rain ${weather.daily
        .reduce((sum, d) => sum + d.precipitationSumMm, 0)
        .toFixed(1)} mm (Open-Meteo)`
    : undefined;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: AgriChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        modelUsed: string;
        timestamp: string;
      }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          context: {
            district: selectedDistrict,
            farmName: activeFarm?.name,
            soilType: latestSoilProfile?.soilType,
            currentCrop: latestSoilProfile?.currentCrop,
            weatherSummary,
          },
          language,
          fastMode,
        }),
      });

      const modelMsg: AgriChatMessage = {
        id: `mod_${Date.now()}`,
        role: 'model',
        text: res.reply,
        timestamp: res.timestamp,
        modelUsed: res.modelUsed,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini Farming Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta'
              ? 'AI விவசாய உதவியாளர் (தமிழ் & English)'
              : 'Uzhavan Connect Farming Assistant'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'உங்கள் மாவட்டம், மண் மற்றும் நேரடி வானிலை அடிப்படையில் தொடர் உரையாடல் மூலம் வேளாண் ஆலோசனை பெறுங்கள்.'
              : 'Multi-turn Tamil Nadu agronomy assistant aware of your active district, saved farm profile, and live Open-Meteo weather.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFastMode((f) => !f)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              fastMode
                ? 'border-[#1B5E3A] bg-[#EAF3ED] text-[#154B2E]'
                : 'border-[#D4DAD0] bg-white text-[#4E5D53] hover:bg-[#F2F4EE]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {fastMode ? 'Fast Mode (Flash-Lite)' : 'Standard Mode (Gemini 4)'}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-xs font-semibold text-[#4E5D53] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Chat
            </button>
          )}
        </div>
      </div>

      {/* Active Grounded Context Strip */}
      <div className="rounded-xl border border-[#E4E7DF] bg-white px-4 py-3 text-xs text-[#4E5D53] flex flex-wrap items-center gap-x-5 gap-y-1.5">
        <span>
          <strong className="text-[#18221C]">District:</strong> {distInfo.name} ({distInfo.agroClimaticZone})
        </span>
        {activeFarm && (
          <span>
            <strong className="text-[#18221C]">Farm:</strong> {activeFarm.name}
          </span>
        )}
        {latestSoilProfile?.soilType && (
          <span>
            <strong className="text-[#18221C]">Soil:</strong> {latestSoilProfile.soilType}
          </span>
        )}
        <span>
          <strong className="text-[#18221C]">Live Weather:</strong>{' '}
          {weather
            ? `${weather.current.temperatureC.toFixed(1)}°C · ${weather.current.humidityPct}% RH`
            : 'Not loaded'}
        </span>
      </div>

      {/* Chat Thread Container */}
      <section className="rounded-xl border border-[#E4E7DF] bg-white flex flex-col h-[560px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-5">
              <div className="h-11 w-11 rounded-xl bg-[#EAF3ED] text-[#1B5E3A] flex items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#18221C]">
                  {language === 'ta'
                    ? 'உங்கள் விவசாயக் கேள்வியைக் கேளுங்கள்'
                    : 'Ask a Tamil Nadu Farming Question'}
                </h2>
                <p className="text-xs text-[#5E6E63] leading-relaxed">
                  {language === 'ta'
                    ? 'பயிர் தேர்வு, மழைக்கால வடிகால், பூச்சி மேலாண்மை அல்லது மண் பரிசோதனை குறித்து தமிழிலோ ஆங்கிலத்திலோ கேட்கலாம்.'
                    : 'Ask about crop selection, irrigation timing around Open-Meteo rain forecasts, pest scouting, or TNAU soil testing. The assistant remembers your conversation and stays grounded in verified inputs.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {QUICK_PROMPTS[language].map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] px-3.5 py-2.5 text-xs text-[#18221C] hover:border-[#1B5E3A] hover:bg-[#F0FDF4] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'model' && (
                  <span className="h-7 w-7 rounded-lg bg-[#EAF3ED] text-[#1B5E3A] flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#1B5E3A] text-white'
                      : 'bg-[#F7F8F5] border border-[#E4E7DF] text-[#18221C]'
                  }`}
                >
                  <div>{msg.text}</div>
                  <p
                    className={`mt-2 text-[10px] font-mono-num ${
                      msg.role === 'user' ? 'text-white/75' : 'text-[#76857B]'
                    }`}
                  >
                    {formatTimestamp(msg.timestamp)}
                    {msg.modelUsed ? ` · ${msg.modelUsed}` : ''}
                  </p>
                </div>
                {msg.role === 'user' && (
                  <span className="h-7 w-7 rounded-lg bg-[#ECEFE8] text-[#4E5D53] flex items-center justify-center shrink-0 mt-0.5">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start gap-3">
              <span className="h-7 w-7 rounded-lg bg-[#EAF3ED] text-[#1B5E3A] flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </span>
              <div className="rounded-xl border border-[#E4E7DF] bg-[#F7F8F5] px-4 py-3 text-xs text-[#5E6E63]">
                {language === 'ta'
                  ? 'Gemini வேளாண் ஆலோசனை தயாராகிறது...'
                  : 'Preparing Tamil Nadu agronomy response...'}
              </div>
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {error && (
          <div className="mx-5 mb-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[#E4E7DF] p-3.5 bg-[#FAFBFA] flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={
              language === 'ta'
                ? 'உங்கள் பயிர், நீர்ப்பாசனம் அல்லது வானிலை கேள்வியை தட்டச்சு செய்யுங்கள்...'
                : 'Type your farming question (Enter to send, Shift+Enter for new line)...'
            }
            className="flex-1 resize-none rounded-lg border border-[#D4DAD0] bg-white px-3.5 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {language === 'ta' ? 'அனுப்பு' : 'Send'}
          </button>
        </form>
      </section>
    </div>
  );
};
