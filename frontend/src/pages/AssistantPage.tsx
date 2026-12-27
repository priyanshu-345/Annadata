import React, { useState } from 'react';
import { Bookmark, BookOpen, CheckCircle2, Mic, MicOff, PhoneCall, Send, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';

interface ChatMsg {
  id: string;
  sender: 'farmer' | 'ai';
  text: string;
  cite?: string;
}

const SAMPLE_PROMPTS = [
  'Mere gehun ke patte peele ho rahe hain, kya karun?',
  'Aaj Lucknow mandi me gehun ka rate kya hai?',
  'What is the best crop for limited water?',
  'Mango export ke liye kya documents chahiye?',
  'KCC loan kaise milega?',
];

export const AssistantPage: React.FC = () => {
  const { activeFarm, offlineSavedTips, toggleSaveTip, t } = useApp();
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'm0',
      sender: 'ai',
      text: `Namaste! I am Annadata AI Voice Assistant. Connected to your Digital Twin (${activeFarm.name}, ${activeFarm.currentCrop}, moisture ${activeFarm.soil.moisture}%). Speak or type in Hindi, Hinglish, or English!`,
      cite: 'RAG Context · Digital Twin + ICAR/KVK Guidance',
    },
  ]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [grievanceText, setGrievanceText] = useState('');
  const [ticketSaved, setTicketSaved] = useState<string | null>(null);
  const [expertBooked, setExpertBooked] = useState<string | null>(null);

  const buildReply = (query: string): { text: string; cite: string } => {
    const q = query.toLowerCase();
    if (q.includes('peele') || q.includes('yellow') || q.includes('rust') || q.includes('disease') || q.includes('patte')) {
      return {
        text: `Yellowing leaves on ${activeFarm.currentCrop} can be caused by Nitrogen deficiency (your soil N is ${activeFarm.soil.nitrogen} kg/ha — Low), waterlogging, or early stripe rust. Before spraying anything: (1) Check underside of leaves for yellow powdery pustules, (2) Upload a daylight close-up in Crop Doctor AI (Module 07), and (3) Request expert confirmation if confidence <75%.`,
        cite: 'ICAR Wheat Pathology Guide + Digital Twin Soil Record',
      };
    }
    if (q.includes('mandi') || q.includes('rate') || q.includes('price') || q.includes('bhav')) {
      return {
        text: `Lucknow Naveen Mandi (e-NAM) Wheat modal rate is ₹2,480/q (above MSP ₹2,425/q). Malihabad local mandi is ₹2,400/q. However, FPO Bulk Pool (₹2,520/q, lower commission) often gives a higher NET profit after transport & loading. Open Mandi Intelligence (Module 15) to compare exact net return!`,
        cite: 'AGMARKNET / e-NAM Sample Feed + Profit Optimizer',
      };
    }
    if (q.includes('water') || q.includes('paani') || q.includes('limited') || q.includes('crop')) {
      return {
        text: `For limited water & ${activeFarm.soil.texture} soil, AI recommends Mustard (240 mm), Chickpea/Chana (210 mm), or Zaid Moong (220 mm) over high-water Paddy (1,180 mm). Use the Digital Twin What-If Simulator in AI Crop Planner (Module 03) to compare net profit per drop.`,
        cite: 'Soil & Water Optimization Engine',
      };
    }
    if (q.includes('export') || q.includes('mango') || q.includes('apeda') || q.includes('videsh')) {
      return {
        text: `For exporting GI Malihabadi Dasheri Mango (e.g., to UAE or UK), prepare: APEDA RCMC registration, IEC code (DGFT), MRL residue lab report, Phytosanitary Certificate (NPPO), cold-chain 12.5°C packing, and QR Traceability Batch ID. Open Export-Import Hub (Module 17) for the full checklist & margin calculator.`,
        cite: 'APEDA / DGFT Compliance Checklist',
      };
    }
    if (q.includes('kcc') || q.includes('loan') || q.includes('insurance') || q.includes('pmfby') || q.includes('bima')) {
      return {
        text: `Based on ${activeFarm.areaAcres} acres, your indicative Kisan Credit Card (KCC) working-capital limit is ~₹${Math.round(activeFarm.areaAcres * 34000).toLocaleString('en-IN')}. Timely repayment helps access subsidized ~4% effective interest. For crop insurance (PMFBY), Rabi farmer share is typically 1.5%. Open Finance & Insurance (Module 11) for details.`,
        cite: 'KCC & PMFBY Scheme Reference',
      };
    }
    return {
      text: `Got your question about "${query}". Your active plot ${activeFarm.name} has Soil Score tuned to ${activeFarm.soil.texture} soil (pH ${activeFarm.soil.ph.toFixed(1)}, moisture ${activeFarm.soil.moisture}%). Try asking about yellowing leaves, mandi rates, irrigation, KCC loans, or mango exports!`,
      cite: 'Annadata Knowledge Engine (Offline-Capable)',
    };
  };

  const speak = (text: string) => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'en-IN';
        utt.rate = 0.96;
        window.speechSynthesis.speak(utt);
      }
    } catch {}
  };

  const sendMessage = (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean) return;
    const reply = buildReply(clean);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'farmer', text: clean },
      { id: `a-${Date.now() + 1}`, sender: 'ai', text: reply.text, cite: reply.cite },
    ]);
    if (!textToSend) setInput('');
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
      sendMessage('Mere gehun ke patte peele ho rahe hain, kya karun?');
      return;
    }
    const recognition = new Rec();
    recognition.lang = 'hi-IN';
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

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 18 · Category L (Problems 101–110) · Innovation 7"
        title={t('AI Voice Assistant & Expert Support Hub', 'AI आवाज़ सहायक व विशेषज्ञ सहायता')}
        subtitle={t(
          'Speak in Hindi/English without typing. Includes cited RAG advisories, offline saved tips, and farmer grievance ticketing.',
          'बिना टाइप किए बोलकर सवाल पूछें — ऑफ़लाइन सेव सलाह और शिकायत ट्रैकर के साथ।'
        )}
      />

      <SolvedProblemsStrip problemNumbers={[101, 102, 103, 104, 106, 107]} title="AI Tutor, Bilingual Hindi/English, Offline Cache, Voice-First, Experts & Grievance (#101–#104, #106–#107)" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chat Interface */}
        <SectionCard title="Voice-First Agriculture Tutor" subtitle="Uses browser Web Speech API (STT/TTS) + Digital Twin context" className="lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {SAMPLE_PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => sendMessage(p)}
                className="rounded-full bg-[#FAF8F3] hover:bg-[#E4F2E8] border border-[#DDD7C8] px-3 py-1 text-[11px] font-semibold text-[#14532D] transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-3 max-h-[380px] overflow-y-auto pr-1 mb-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'farmer' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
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
                        <button onClick={() => speak(m.text)} className="inline-flex items-center gap-1 font-bold text-[#14532D] hover:underline">
                          <Volume2 className="h-3 w-3" /> Listen
                        </button>
                        <button onClick={() => toggleSaveTip(m.text)} className="inline-flex items-center gap-1 font-bold text-[#B45309] hover:underline">
                          <Bookmark className="h-3 w-3" /> {offlineSavedTips.includes(m.text) ? 'Saved' : 'Save Offline'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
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
              className={`rounded-xl px-3.5 py-2.5 text-white shrink-0 transition-colors ${
                listening ? 'bg-[#B91C1C] animate-pulse' : 'bg-[#D97706] hover:bg-[#B45309]'
              }`}
              title="Speak in Hindi / English"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('Ask about diseases, mandi rates, irrigation, exports…', 'रोग, मंडी भाव, सिंचाई या निर्यात के बारे में पूछें…')}
              className="flex-1 rounded-xl border border-[#DDD7C8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#14532D]"
            />
            <button type="submit" className="rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] px-4 py-2.5 text-white font-bold">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </SectionCard>

        {/* Offline Saved Tips & Grievance */}
        <div className="lg:col-span-4 space-y-5">
          <SectionCard title="Offline Saved Advisories" subtitle="Accessible without internet on device" right={<StatusBadge variant="good">{offlineSavedTips.length} Cached</StatusBadge>}>
            <div className="space-y-2 text-xs">
              {offlineSavedTips.map((tip, i) => (
                <div key={i} className="rounded-xl bg-[#FAF8F3] border border-[#E3DDD0] p-3 text-[#14231B]">
                  {tip}
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Expert Call & Grievance Desk" subtitle="Escalate fraud, delayed payment or crop loss">
            <textarea
              rows={3}
              value={grievanceText}
              onChange={(e) => setGrievanceText(e.target.value)}
              placeholder="Describe issue (e.g., delayed buyer payment or suspected fake seed batch)..."
              className="w-full rounded-xl border border-[#DDD7C8] bg-white p-3 text-xs outline-none focus:border-[#14532D]"
            />
            <button
              onClick={async () => {
                if (!grievanceText.trim()) return;
                const msg = grievanceText.trim();
                let id = `ANX-${Math.floor(10000 + Math.random() * 89999)}`;
                let saved = false;
                try {
                  const res = await fetch('http://localhost:8010/api/support/tickets', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subject: 'Farmer Grievance / Advisory', message: msg }),
                  });
                  if (res.ok) {
                    const d = await res.json();
                    id = d.id;
                    saved = true;
                  }
                } catch {}
                setTicketSaved(`Ticket #${id} logged for expert/FPO resolution${saved ? ' (saved to SQLite)' : ''}.`);
                setGrievanceText('');
              }}
              className="mt-2 w-full rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] py-2.5 text-xs font-bold text-white"
            >
              Submit Support Ticket
            </button>
            {ticketSaved && (
              <div className="mt-2 text-xs font-semibold text-[#14532D] flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" /> {ticketSaved}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Agronomy Expert Directory (#106) */}
      <SectionCard title="Book Verified Agronomy Experts (Problem #106)" subtitle="Hybrid AI + Human support when field confirmation is needed" right={<PhoneCall className="h-5 w-5 text-[#14532D]" />}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {[
            { name: 'Dr. Arvind Mishra', spec: 'Wheat & Soil Fertility (KVK Lucknow)', lang: 'Hindi / English', slot: 'Today 4:30 PM' },
            { name: 'Dr. Kavita Singh', spec: 'Plant Pathology & Potato Blight IPM', lang: 'Hindi / English', slot: 'Tomorrow 10:00 AM' },
            { name: 'R.K. Tiwari', spec: 'APEDA Mango Export & Packhouse Standards', lang: 'Hindi / English', slot: 'Tomorrow 2:00 PM' },
          ].map((ex) => (
            <div key={ex.name} className="rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="font-extrabold text-[#14231B] text-sm">{ex.name}</div>
                <div className="text-[#4A5A50] mt-0.5">{ex.spec}</div>
                <div className="text-[11px] text-[#14532D] font-semibold mt-1">{ex.lang} · Next: {ex.slot}</div>
              </div>
              <button
                onClick={() => setExpertBooked(ex.name)}
                className={`w-full rounded-lg py-2 font-bold ${expertBooked === ex.name ? 'bg-[#E4F2E8] text-[#14532D]' : 'bg-[#14532D] text-white hover:bg-[#1E6B3E]'}`}
              >
                {expertBooked === ex.name ? 'Callback Booked ✓' : 'Request Expert Call'}
              </button>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Crop-Wise PDF Guides, Video Tutorials & FAQs (Module 15) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="Crop-Wise Knowledge Guides & PDF Resources" right={<BookOpen className="h-5 w-5 text-[#059669]" />} className="lg:col-span-6">
          <div className="space-y-2.5 text-xs">
            {[
              { name: 'ICAR Wheat HD-3086 Production Handbook (Hindi/EN)', src: 'https://icar.org.in/' },
              { name: 'APEDA Mango Export & MRL Compliance Guide', src: 'https://apeda.gov.in/' },
              { name: 'Soil Health Card Nutrient Manual', src: 'https://soilhealth.dac.gov.in/' },
              { name: 'PMFBY Crop Insurance Claim Guide', src: 'https://pmfby.gov.in/' },
            ].map((g) => (
              <a
                key={g.name}
                href={g.src}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:border-[#059669] p-3 flex items-center justify-between gap-2 font-bold text-[#0A2F1F]"
              >
                <span>{g.name}</span>
                <span className="text-[10px] text-[#059669]">Open Portal ↗</span>
              </a>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Frequently Asked Questions (FAQ)" className="lg:col-span-6">
          <div className="space-y-2.5 text-xs">
            {[
              { q: 'Does camera NPK replace a soil lab?', a: 'No — photos screen only surface moisture/salt crust. Use Soil Health Card reports for exact NPK & pH.' },
              { q: 'How do I activate YOLOv8 bori counting?', a: 'Annotate 80–200 warehouse photos, run ml/train_bori_yolo.py, and restart FastAPI — serve_api.py auto-loads ml/models/bori_yolo.pt!' },
              { q: 'Is Hindi Voice AI supported offline?', a: 'Saved advisories stay cached on device via localStorage; STT/TTS uses browser Web Speech API.' },
            ].map((f) => (
              <div key={f.q} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-3">
                <div className="font-bold text-[#0A2F1F]">{f.q}</div>
                <div className="text-[#46574E] mt-0.5">{f.a}</div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
