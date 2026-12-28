import React, { useEffect, useState } from 'react';
import { Bookmark, BookOpen, CheckCircle2, Loader2, Mic, MicOff, PhoneCall, Send, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../config/apiBase';
import { PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';

interface ChatMsg {
  id: string;
  sender: 'farmer' | 'ai';
  text: string;
  cite?: string;
  engine?: string;
}

const SPEECH_LOCALE: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  pa: 'pa-IN',
  mr: 'mr-IN',
  bho: 'hi-IN',
  gu: 'gu-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  or: 'or-IN',
  ur: 'ur-IN',
};

const SAMPLE_PROMPTS: Record<string, string[]> = {
  hi: [
    'मेरे गेहूँ के पत्ते पीले हो रहे हैं, क्या करूँ?',
    'आज मंडी में फसल का भाव कैसे तुलना करें?',
    'कम पानी में कौन सी फसल अच्छी होगी?',
    'PM-KISAN और KCC लोन कैसे मिलेगा?',
  ],
  en: [
    'My wheat leaves are turning yellow, what should I do?',
    'How do I compare mandi net profit?',
    'Which crop is best for limited water?',
    'What documents are needed for mango export?',
  ],
  pa: [
    'ਮੇਰੀ ਕਣਕ ਦੇ ਪੱਤੇ ਪੀਲੇ ਹੋ ਰਹੇ ਹਨ, ਕੀ ਕਰਾਂ?',
    'ਘੱਟ ਪਾਣੀ ਵਿੱਚ ਕਿਹੜੀ ਫ਼ਸਲ ਚੰਗੀ ਹੋਵੇਗੀ?',
  ],
  mr: [
    'माझ्या गव्हाची पाने पिवळी पडत आहेत, काय करू?',
    'कमी पाण्यात कोणते पीक चांगले येईल?',
  ],
  bho: [
    'हमार गेहूँ के पतई पीयर होत बा, का करीं?',
    'कम पानी में कवन फसल बढ़िया होई?',
  ],
};

export const AssistantPage: React.FC = () => {
  const { activeFarm, offlineSavedTips, toggleSaveTip, lang, t } = useApp();
  const [geminiActive, setGeminiActive] = useState(false);
  const [geminiModel, setGeminiModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'm0',
      sender: 'ai',
      text: t(
        `Namaste! I am Annadata AI Voice Assistant. Connected to ${activeFarm.name} (${activeFarm.currentCrop}, moisture ${activeFarm.soil.moisture}%). Speak or type in any of our 13 Indian languages!`,
        `नमस्ते! मैं अन्नदाता AI आवाज़ सहायक हूँ। आपके खेत (${activeFarm.name}, ${activeFarm.currentCrop}, नमी ${activeFarm.soil.moisture}%) से जुड़ा हूँ। बोलकर या लिखकर किसी भी भाषा में पूछें!`
      ),
      cite: 'Multilingual Gemini AI + Digital Twin Context',
    },
  ]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [grievanceText, setGrievanceText] = useState('');
  const [ticketSaved, setTicketSaved] = useState<string | null>(null);
  const [expertBooked, setExpertBooked] = useState<string | null>(null);

  useEffect(() => {
    fetch(apiUrl('/api/assistant/status'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.geminiConfigured) {
          setGeminiActive(true);
          setGeminiModel(d.model || 'Gemini Flash');
        }
      })
      .catch(() => {});
  }, []);

  const buildLocalFallback = (query: string): { text: string; cite: string; engine: string } => {
    const q = query.toLowerCase().trim();
    const isGreet = /^(hi+|hello+|hey+|hlo|namaste|namaskar|pranam|ram ram|good\s*(morning|evening|afternoon)|नमस्ते|नमस्कार|प्रणाम|हाय|हेलो)[!.,?\s]*$/i.test(q) || ['kaise ho', 'how are you', 'who are you', 'कैसे हो'].some((k) => q.includes(k));
    const isDisease = ['peele', 'yellow', 'rust', 'disease', 'patte', 'blight', 'रोग', 'पीले', 'पत्ती', 'ਬੀਮਾਰੀ', 'ਪੱਤੇ', 'पिवळी', 'पीयर'].some((k) => q.includes(k));
    const isMandi = ['mandi', 'rate', 'price', 'bhav', 'msp', 'मंडी', 'भाव', 'ਭਾਅ', 'बाजारभाव'].some((k) => q.includes(k));
    const isWater = ['water', 'paani', 'sinchai', 'irrigation', 'drip', 'पानी', 'सिंचाई', 'ਪਾਣੀ', 'पाणी'].some((k) => q.includes(k));
    const isScheme = ['kcc', 'loan', 'pmfby', 'bima', 'pm-kisan', 'योजना', 'लोन', 'बीमा'].some((k) => q.includes(k));
    const isBigha = ['bigha', 'biswa', 'acre', 'hectare', 'बीघा', 'बिस्वा', 'एकड़', 'पक्का', 'कच्चा'].some((k) => q.includes(k));

    if (isGreet) {
      if (lang === 'hi') return { text: `नमस्ते किसान भाई! मैं ठीक हूँ और आपकी मदद के लिए तैयार हूँ (${activeFarm.currentCrop}, नमी ${activeFarm.soil.moisture}%)। रोग, खाद, मंडी भाव/MSP, मौसम, सिंचाई, बीघा माप या सरकारी योजना के बारे में कुछ भी पूछें!`, cite: 'Annadata Multilingual AI', engine: 'offline-multilingual' };
      if (lang === 'pa') return { text: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਕਿਸਾਨ ਭਾਈ! ਮੈਂ ਮਦਦ ਲਈ ਤਿਆਰ ਹਾਂ (${activeFarm.currentCrop})। ਰੋਗ, ਖਾਦ, ਮੰਡੀ ਭਾਅ, ਮੌਸਮ ਜਾਂ ਯੋਜਨਾ ਬਾਰੇ ਪੁੱਛੋ!`, cite: 'Annadata Multilingual AI', engine: 'offline-multilingual' };
      if (lang === 'mr') return { text: `नमस्कार शेतकरी मित्रांनो! मी मदतीसाठी तयार आहे (${activeFarm.currentCrop}). रोग, खते, बाजारभाव, हवामान किंवा योजनांबद्दल विचारा!`, cite: 'Annadata Multilingual AI', engine: 'offline-multilingual' };
      if (lang === 'bho') return { text: `प्रणाम किसान भाई! हम राउर मदद खातिर तैयार बानी (${activeFarm.currentCrop})। रोग, खाद, मंडी भाव भा मौसम के बारे में पूछीं!`, cite: 'Annadata Multilingual AI', engine: 'offline-multilingual' };
      return { text: `Namaste! I am your Annadata AI Voice Assistant (${activeFarm.currentCrop}, moisture ${activeFarm.soil.moisture}%). Ask me anything about crop diseases, NPK, mandi prices/MSP, weather, irrigation, bigha conversion, or schemes!`, cite: 'Annadata Multilingual AI', engine: 'offline-multilingual' };
    }
    if (isBigha) {
      return {
        text: lang === 'hi'
          ? `UP मानक: 1 पक्का बीघा = 2,529.29 वर्ग मीटर (20 बिस्वा), 1 कच्चा बीघा = 843.10 वर्ग मीटर (1/3 पक्का बीघा), 1 एकड़ = 4,046.86 वर्ग मीटर (~1.6 पक्का / ~4.8 कच्चा बीघा)।`
          : `UP Standard: 1 Pucca Bigha = 2,529.29 sq m (20 biswa), 1 Kachha Bigha = 843.10 sq m (1/3 Pucca Bigha), 1 Acre = 4,046.86 sq m (~1.6 Pucca / ~4.8 Kachha Bigha).`,
        cite: 'UP Land Unit Standard',
        engine: 'offline-multilingual',
      };
    }

    if (isDisease) {
      if (lang === 'hi') return { text: `${activeFarm.currentCrop} में पत्ते पीले होना नाइट्रोजन कमी (N: ${activeFarm.soil.nitrogen}), नमी या फफूँद रोग से हो सकता है। Crop Doctor AI में पत्ती की फोटो स्कैन करें और दवा से पहले KVK विशेषज्ञ से पुष्टि करें।`, cite: 'ICAR / KVK Safe Guidance', engine: 'offline-multilingual' };
      if (lang === 'pa') return { text: `${activeFarm.currentCrop} ਦੇ ਪੱਤੇ ਪੀਲੇ ਹੋਣ ਦਾ ਕਾਰਨ ਨਾਈਟ੍ਰੋਜਨ ਦੀ ਘਾਟ (N: ${activeFarm.soil.nitrogen}) ਜਾਂ ਉੱਲੀ ਰੋਗ ਹੋ ਸਕਦਾ ਹੈ। Crop Doctor AI ਨਾਲ ਸਕੈਨ ਕਰੋ ਤੇ KVK ਮਾਹਿਰ ਦੀ ਸਲਾਹ ਲਓ।`, cite: 'ICAR / KVK Guidance', engine: 'offline-multilingual' };
      if (lang === 'mr') return { text: `${activeFarm.currentCrop} पिकाची पाने पिवळी पडण्याची कारणे नत्र कमतरता (N: ${activeFarm.soil.nitrogen}) किंवा रोग असू शकतात. Crop Doctor AI मध्ये फोटो तपासा आणि KVK तज्ज्ञांचा सल्ला घ्या.`, cite: 'ICAR / KVK Guidance', engine: 'offline-multilingual' };
      if (lang === 'bho') return { text: `${activeFarm.currentCrop} के पतई पीयर भइल नाइट्रोजन कमी (N: ${activeFarm.soil.nitrogen}) भा फफूंद रोग से हो सकेला। Crop Doctor AI से स्कैन करीं आ KVK से सलाह लीं।`, cite: 'ICAR / KVK Guidance', engine: 'offline-multilingual' };
      return { text: `Yellowing leaves on ${activeFarm.currentCrop} can indicate Nitrogen deficiency (N: ${activeFarm.soil.nitrogen} kg/ha), waterlogging, or fungal disease. Scan in Crop Doctor AI and confirm with your local KVK before spraying.`, cite: 'ICAR / KVK Safe Guidance', engine: 'offline-multilingual' };
    }
    if (isMandi) {
      return {
        text: lang === 'hi'
          ? `मंडी में बेचने से पहले 'Mandi Prices' पेज पर e-NAM भाव, MSP और भाड़ा घटाकर शुद्ध मुनाफ़ा ज़रूर तुलना करें।`
          : `Compare MSP, e-NAM rates, transport cost, and net profit inside Mandi Prices before selling.`,
        cite: 'Mandi Profit Optimizer',
        engine: 'offline-multilingual',
      };
    }
    if (isWater) {
      return {
        text: lang === 'hi'
          ? `आपकी ${activeFarm.soil.texture} मिट्टी में नमी ${activeFarm.soil.moisture}% है। पहले मौसम पेज पर बारिश देखें; सुबह 6–9 बजे सिंचाई सबसे अच्छी रहती है।`
          : `Soil moisture is ${activeFarm.soil.moisture}%. Check 72h rain forecast in Weather first; irrigate early morning (6–9 AM) to cut evaporation.`,
        cite: 'Smart Irrigation Advisory',
        engine: 'offline-multilingual',
      };
    }
    if (isScheme) {
      return {
        text: lang === 'hi'
          ? `KCC, PM-KISAN और PMFBY फसल बीमा की पूरी जानकारी के लिए आधिकारिक पोर्टल देखें या किसान कॉल सेंटर 1800-180-1551 पर मुफ्त कॉल करें।`
          : `For KCC, PM-KISAN, and PMFBY insurance, visit official portals or call Kisan Call Centre 1800-180-1551 (toll-free).`,
        cite: 'Official Helpline 1800-180-1551',
        engine: 'offline-multilingual',
      };
    }
    return {
      text: lang === 'hi'
        ? `"${query}" — मैं आपकी फसल (${activeFarm.currentCrop}, ${activeFarm.soil.texture} मिट्टी, नमी ${activeFarm.soil.moisture}%) के अनुसार मदद करने को तैयार हूँ। रोग, मंडी भाव, सिंचाई, खाद या योजना के बारे में पूछें!`
        : `Got your question: "${query}" (${activeFarm.currentCrop}, ${activeFarm.soil.texture} soil, moisture ${activeFarm.soil.moisture}%). Ask about diseases, mandi prices, irrigation, soil NPK, or schemes!`,
      cite: 'Annadata Multilingual Engine (Offline-Ready)',
      engine: 'offline-multilingual',
    };
  };

  const speak = (text: string) => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = SPEECH_LOCALE[lang] || 'en-IN';
        utt.rate = 0.95;
        window.speechSynthesis.speak(utt);
      }
    } catch {}
  };

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || busy) return;
    if (!textToSend) setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'farmer', text: clean }]);
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/assistant/ask'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          language: lang,
          farm_name: activeFarm.name,
          crop: activeFarm.currentCrop,
          soil_texture: activeFarm.soil.texture,
          soil_ph: activeFarm.soil.ph,
          soil_moisture: activeFarm.soil.moisture,
          nitrogen: activeFarm.soil.nitrogen,
          area_acres: activeFarm.areaAcres,
          district: activeFarm.district,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, sender: 'ai', text: d.answer, cite: d.cite, engine: d.engine },
        ]);
        return;
      }
    } catch {
      // Offline / Netlify without backend -> seamless local multilingual reply
    } finally {
      setBusy(false);
    }
    const fb = buildLocalFallback(clean);
    setMessages((prev) => [
      ...prev,
      { id: `a-${Date.now()}`, sender: 'ai', text: fb.text, cite: fb.cite, engine: fb.engine },
    ]);
  };

  const startVoiceCapture = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      sendMessage(SAMPLE_PROMPTS[lang]?.[0] || SAMPLE_PROMPTS.en[0]);
      return;
    }
    const recognition = new Rec();
    recognition.lang = SPEECH_LOCALE[lang] || 'hi-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      sendMessage(transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const prompts = SAMPLE_PROMPTS[lang] || SAMPLE_PROMPTS.en;

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 18 · Multilingual Gemini Voice Assistant"
        title={t('AI Voice Assistant & Expert Support Hub', 'AI आवाज़ सहायक व विशेषज्ञ सहायता')}
        subtitle={t(
          'Speak or type in 13 languages (Hindi, Punjabi, Marathi, Bhojpuri, English & more) with voice playback and offline fallback.',
          '13 भाषाओं में बोलकर या लिखकर किसी भी खेती सवाल का जवाब पाएं — आवाज़ और ऑफ़लाइन सपोर्ट के साथ।'
        )}
        actions={
          <StatusBadge variant={geminiActive ? 'good' : 'info'}>
            <Sparkles className="h-3 w-3 mr-1" />
            {geminiActive ? `Live Gemini (${geminiModel})` : 'Multilingual Mode Ready'}
          </StatusBadge>
        }
      />

      <SolvedProblemsStrip problemNumbers={[101, 102, 103, 104, 106, 107]} title="AI Tutor, 13-Language Support, Offline Cache, Voice-First, Experts & Grievance" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="Voice-First Multilingual Agriculture Tutor" subtitle={`Active Voice Locale: ${SPEECH_LOCALE[lang] || 'en-IN'} · Digital Twin connected`} className="lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {prompts.map((p) => (
              <button
                key={p}
                onClick={() => sendMessage(p)}
                className="rounded-full bg-[#FAF8F3] hover:bg-[#E4F2E8] border border-[#DDD7C8] px-3 py-1 text-[11px] font-semibold text-[#14532D] transition-colors text-left cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-3 max-h-[400px] overflow-y-auto pr-1 mb-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'farmer' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-line ${
                    m.sender === 'farmer'
                      ? 'bg-[#14532D] text-white'
                      : 'bg-[#FAF8F3] border border-[#E3DDD0] text-[#14231B]'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.sender === 'ai' && (
                    <div className="mt-2 pt-2 border-t border-[#E3DDD0] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5B6B60]">
                      <span className="font-semibold">{m.cite}</span>
                      <div className="flex items-center gap-2">
                        <button onClick={() => speak(m.text)} className="inline-flex items-center gap-1 font-bold text-[#14532D] hover:underline cursor-pointer">
                          <Volume2 className="h-3 w-3" /> Listen
                        </button>
                        <button onClick={() => toggleSaveTip(m.text)} className="inline-flex items-center gap-1 font-bold text-[#B45309] hover:underline cursor-pointer">
                          <Bookmark className="h-3 w-3" /> {offlineSavedTips.includes(m.text) ? 'Saved' : 'Save Offline'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-[#FAF8F3] border border-[#E3DDD0] px-4 py-2.5 text-xs text-[#46574E] inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#059669]" /> Thinking…
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex gap-2"
          >
            <button
              type="button"
              onClick={startVoiceCapture}
              className={`rounded-xl px-3.5 py-2.5 text-white shrink-0 transition-colors cursor-pointer ${
                listening ? 'bg-[#B91C1C] animate-pulse' : 'bg-[#D97706] hover:bg-[#B45309]'
              }`}
              title="Speak in your selected language"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('Ask about diseases, mandi rates, irrigation, exports…', 'रोग, मंडी भाव, सिंचाई या निर्यात के बारे में पूछें…')}
              className="flex-1 min-w-0 rounded-xl border border-[#DDD7C8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#14532D]"
            />
            <button type="submit" disabled={busy} className="rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] px-4 py-2.5 text-white font-bold cursor-pointer disabled:opacity-60">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </SectionCard>

        {/* Right Side: Offline Cache + Expert Connect + Grievance */}
        <div className="lg:col-span-4 space-y-4">
          <SectionCard title="Offline Saved Advisories" subtitle={`${offlineSavedTips.length} tips cached in local storage`} right={<BookOpen className="h-4 w-4 text-[#14532D]" />}>
            <ul className="space-y-2 max-h-44 overflow-y-auto pr-1 text-xs">
              {offlineSavedTips.map((tip, idx) => (
                <li key={idx} className="rounded-xl bg-[#FAF8F3] border border-[#E3DDD0] p-2.5 text-[#37483D] leading-relaxed">
                  {tip}
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard title="Request KVK / Agronomist Callback" subtitle="Low-confidence cases escalate to human experts">
            <div className="space-y-2 text-xs">
              {['Dr. S. Mishra · Soil & Wheat', 'Dr. R. Singh · Mango & IPM', 'Kisan Call Centre · 1800-180-1551'].map((ex) => (
                <button
                  key={ex}
                  onClick={() => setExpertBooked(ex)}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] hover:border-[#14532D] px-3 py-2 font-semibold text-[#14231B] cursor-pointer"
                >
                  <span>{ex}</span>
                  <PhoneCall className="h-3.5 w-3.5 text-[#14532D]" />
                </button>
              ))}
              {expertBooked && (
                <div className="text-[11px] font-semibold text-[#14532D] flex items-center gap-1 pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Callback noted for {expertBooked}.
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Farmer Grievance Ticket" subtitle="Track subsidy, buyer or input complaints">
            <div className="space-y-2 text-xs">
              <textarea
                rows={2}
                value={grievanceText}
                onChange={(e) => setGrievanceText(e.target.value)}
                placeholder="Describe issue (e.g., delayed buyer payment)…"
                className="w-full rounded-xl border border-[#DDD7C8] bg-[#FAF8F3] p-2.5 outline-none focus:border-[#14532D]"
              />
              <button
                onClick={() => {
                  if (!grievanceText.trim()) return;
                  setTicketSaved(`TKT-${Math.floor(10000 + Math.random() * 89999)}`);
                  setGrievanceText('');
                }}
                className="w-full rounded-xl bg-[#0D2419] hover:bg-[#14532D] py-2 font-bold text-white cursor-pointer"
              >
                Submit Grievance Ticket
              </button>
              {ticketSaved && (
                <StatusBadge variant="good">Ticket {ticketSaved} logged locally</StatusBadge>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
