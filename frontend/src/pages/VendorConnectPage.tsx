import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useUserGps } from '../components/UserGpsPicker';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { API_BASE_URL } from '../config/apiBase';

const API = `${API_BASE_URL}/api/vendor-connect`;

const CATEGORIES = [
  'Crop Buyer',
  'Khad & Fertilizer',
  'Certified Seeds',
  'Equipment & Drip',
  'Packaging & Bags',
  'Transport',
] as const;

interface LiveVendor {
  id: string;
  vendorName: string;
  businessName: string;
  category: string;
  phone: string;
  email: string;
  villageMarket: string;
  district: string;
  state: string;
  licenseNo: string;
  specialties: string[];
  deliveryAvailable: boolean;
  isOnline: boolean;
  lastSeenAt: string;
  createdAt: string;
}

interface LiveInvite {
  id: string;
  inviteCode: string;
  vendorId: string | null;
  targetVendorName: string;
  targetVendorPhone: string;
  targetVendorEmail: string;
  category: string;
  inviteType: string;
  farmerName: string;
  farmerPhone: string;
  farmerEmail: string;
  village: string;
  district: string;
  state: string;
  fieldBigha: number;
  gpsLat: number | null;
  gpsLng: number | null;
  cropOrItem: string;
  quantityLabel: string;
  expectedRateInr: number;
  preferredDate: string;
  message: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  vendorResponseNote: string;
  vendorCounterRateInr: number | null;
  acceptedByVendorName: string;
  acceptedByVendorPhone: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface LiveMessage {
  id: string;
  inviteId: string;
  senderRole: 'farmer' | 'vendor';
  senderName: string;
  body: string;
  createdAt: string;
}

type TabId = 'farmer' | 'vendor' | 'chat';

export const VendorConnectPage: React.FC = () => {
  const { activeFarm, t } = useApp();
  const { user } = useAuth();
  const { userGps } = useUserGps();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState<TabId>('farmer');
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);
  const [loading, setLoading] = useState(false);

  // Live SQLite data — strictly ZERO hardcoded/fake records!
  const [vendors, setVendors] = useState<LiveVendor[]>([]);
  const [invites, setInvites] = useState<LiveInvite[]>([]);
  const [catFilter, setCatFilter] = useState('All');

  // Farmer invite form state (pre-fills only from logged-in user if present; user edits everything freely)
  const [selectedVendorId, setSelectedVendorId] = useState<string>('');
  const [targetVendorName, setTargetVendorName] = useState('');
  const [targetVendorPhone, setTargetVendorPhone] = useState('');
  const [targetVendorEmail, setTargetVendorEmail] = useState('');
  const [category, setCategory] = useState<string>('Crop Buyer');
  const [inviteType, setInviteType] = useState<string>('sell_crop');
  const [farmerName, setFarmerName] = useState(user?.name || '');
  const [farmerPhone, setFarmerPhone] = useState('');
  const [farmerEmail, setFarmerEmail] = useState(user?.email || '');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [fieldBigha, setFieldBigha] = useState('');
  const [attachGps, setAttachGps] = useState(true);
  const [cropOrItem, setCropOrItem] = useState('');
  const [quantityLabel, setQuantityLabel] = useState('');
  const [expectedRateInr, setExpectedRateInr] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [message, setMessage] = useState('');
  const [lastCreatedInvite, setLastCreatedInvite] = useState<LiveInvite | null>(null);

  // Vendor registration form (strictly real self-registration)
  const [vName, setVName] = useState('');
  const [vBusiness, setVBusiness] = useState('');
  const [vCategory, setVCategory] = useState<string>('Crop Buyer');
  const [vPhone, setVPhone] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vMarket, setVMarket] = useState('');
  const [vDistrict, setVDistrict] = useState('');
  const [vState, setVState] = useState('');
  const [vLicense, setVLicense] = useState('');
  const [vSpecialties, setVSpecialties] = useState('');
  const [vDelivery, setVDelivery] = useState(true);
  const [activeVendor, setActiveVendor] = useState<LiveVendor | null>(null);

  // Vendor accept / decline lookup & response
  const [codeLookup, setCodeLookup] = useState('');
  const [respondDrafts, setRespondDrafts] = useState<Record<string, { rate: string; note: string; name: string; phone: string }>>({});

  // Live Chat state
  const [activeChatInviteId, setActiveChatInviteId] = useState<string>('');
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatRole, setChatRole] = useState<'farmer' | 'vendor'>('farmer');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const notify = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    window.setTimeout(() => setToast(null), 4500);
  };

  const fetchAll = useCallback(async () => {
    try {
      const [vr, ir] = await Promise.all([
        fetch(`${API}/vendors`),
        fetch(`${API}/invites`),
      ]);
      if (vr.ok) {
        const vd = await vr.json();
        setVendors(vd.vendors || []);
      }
      if (ir.ok) {
        const idata = await ir.json();
        setInvites(idata.invites || []);
      }
    } catch {
      // Backend temporarily unreachable
    }
  }, []);

  const fetchMessages = useCallback(async (inviteId: string) => {
    if (!inviteId) {
      setMessages([]);
      return;
    }
    try {
      const r = await fetch(`${API}/invites/${inviteId}/messages`);
      if (r.ok) {
        const d = await r.json();
        setMessages(d.messages || []);
      }
    } catch {}
  }, []);

  // Initial load + deep link (?invite=ANX-XXXX) handling
  useEffect(() => {
    fetchAll();
    const codeParam = searchParams.get('invite');
    if (codeParam) {
      setCodeLookup(codeParam.toUpperCase());
      setTab('vendor');
    }
  }, [fetchAll, searchParams]);

  // Real-time Server-Sent Events (SSE) stream + gentle 4s fallback poll
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${API}/stream`);
      es.onopen = () => setSseConnected(true);
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type && data.type !== 'connected') {
            fetchAll();
            if (data.type === 'message_sent' && data.payload?.inviteId === activeChatInviteId) {
              fetchMessages(activeChatInviteId);
            }
          }
        } catch {}
      };
      es.onerror = () => setSseConnected(false);
    } catch {
      setSseConnected(false);
    }
    const poll = window.setInterval(() => {
      fetchAll();
      if (activeChatInviteId) fetchMessages(activeChatInviteId);
    }, 4500);
    return () => {
      if (es) es.close();
      window.clearInterval(poll);
    };
  }, [fetchAll, fetchMessages, activeChatInviteId]);

  useEffect(() => {
    fetchMessages(activeChatInviteId);
  }, [activeChatInviteId, fetchMessages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const acceptedConnections = useMemo(() => invites.filter((i) => i.status === 'ACCEPTED'), [invites]);
  const pendingInvites = useMemo(() => invites.filter((i) => i.status === 'PENDING'), [invites]);
  const activeChatInvite = invites.find((i) => i.id === activeChatInviteId) || acceptedConnections[0] || null;

  useEffect(() => {
    if (!activeChatInviteId && acceptedConnections.length > 0 && tab === 'chat') {
      setActiveChatInviteId(acceptedConnections[0].id);
    }
  }, [tab, acceptedConnections, activeChatInviteId]);

  const filteredVendors = catFilter === 'All' ? vendors : vendors.filter((v) => v.category === catFilter);

  const visibleVendorInvites = useMemo(() => {
    if (codeLookup.trim()) {
      const q = codeLookup.trim().toUpperCase();
      return invites.filter((i) => i.inviteCode.toUpperCase().includes(q) || i.targetVendorPhone.includes(q) || i.farmerPhone.includes(q));
    }
    if (activeVendor) {
      return invites.filter(
        (i) =>
          i.vendorId === activeVendor.id ||
          i.vendorId === null ||
          (activeVendor.phone && i.targetVendorPhone === activeVendor.phone) ||
          i.acceptedByVendorPhone === activeVendor.phone
      );
    }
    return invites;
  }, [invites, codeLookup, activeVendor]);

  const copyInviteLink = (code: string) => {
    const url = `${window.location.origin}/vendors?invite=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    notify(`Invite link copied: ${url}`);
  };

  const handleSelectVendor = (v: LiveVendor) => {
    setSelectedVendorId(v.id);
    setTargetVendorName(`${v.businessName} (${v.vendorName})`);
    setTargetVendorPhone(v.phone);
    setTargetVendorEmail(v.email);
    setCategory(v.category);
  };

  const submitFarmerInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerName.trim() || !farmerPhone.trim() || !cropOrItem.trim()) {
      notify('Farmer Name, Phone, and Crop/Item Requirement are required.', 'err');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API}/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendorId: selectedVendorId || null,
          targetVendorName,
          targetVendorPhone,
          targetVendorEmail,
          category,
          inviteType,
          farmerName,
          farmerPhone,
          farmerEmail,
          village,
          district,
          state: stateName,
          fieldBigha: Number(fieldBigha) || 0,
          gpsLat: attachGps && userGps ? userGps.lat : null,
          gpsLng: attachGps && userGps ? userGps.lng : null,
          cropOrItem,
          quantityLabel,
          expectedRateInr: Number(expectedRateInr) || 0,
          preferredDate,
          message,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.detail || 'Could not send invite.', 'err');
      } else {
        setLastCreatedInvite(d.invite);
        notify(`Live invite ${d.invite.inviteCode} sent! Waiting for vendor to accept.`);
        fetchAll();
      }
    } catch {
      notify('Backend server not reachable on port 8010.', 'err');
    } finally {
      setLoading(false);
    }
  };

  const submitVendorRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim() || !vBusiness.trim() || !vPhone.trim()) {
      notify('Owner Name, Shop/Business Name, and Phone are required.', 'err');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API}/vendors/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendorName: vName,
          businessName: vBusiness,
          category: vCategory,
          phone: vPhone,
          email: vEmail,
          villageMarket: vMarket,
          district: vDistrict,
          state: vState,
          licenseNo: vLicense,
          specialties: vSpecialties,
          deliveryAvailable: vDelivery,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.detail || 'Registration failed.', 'err');
      } else {
        setActiveVendor(d.vendor);
        notify(`${d.vendor.businessName} registered live (${d.vendor.id})! You can now accept invites.`);
        fetchAll();
      }
    } catch {
      notify('Backend server not reachable on port 8010.', 'err');
    } finally {
      setLoading(false);
    }
  };

  const respondToInvite = async (inv: LiveInvite, action: 'accept' | 'decline') => {
    const draft = respondDrafts[inv.id] || { rate: '', note: '', name: '', phone: '' };
    const responderName = draft.name.trim() || activeVendor?.vendorName || vName.trim() || inv.targetVendorName || 'Vendor';
    const responderPhone = draft.phone.trim() || activeVendor?.phone || vPhone.trim() || inv.targetVendorPhone;
    try {
      const res = await fetch(`${API}/invites/${inv.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          vendorId: activeVendor?.id || null,
          vendorName: responderName,
          vendorPhone: responderPhone,
          counterRateInr: draft.rate ? Number(draft.rate) : null,
          responseNote: draft.note,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.detail || 'Response failed.', 'err');
      } else {
        notify(
          action === 'accept'
            ? `Invite ${inv.inviteCode} ACCEPTED! Live chat is now open.`
            : `Invite ${inv.inviteCode} declined.`
        );
        await fetchAll();
        if (action === 'accept') {
          setActiveChatInviteId(inv.id);
          setChatRole('vendor');
          setTab('chat');
        }
      }
    } catch {
      notify('Could not reach backend.', 'err');
    }
  };

  const cancelInvite = async (id: string) => {
    await fetch(`${API}/invites/${id}/cancel`, { method: 'POST' });
    fetchAll();
  };

  const deleteInvite = async (id: string) => {
    await fetch(`${API}/invites/${id}`, { method: 'DELETE' });
    if (activeChatInviteId === id) setActiveChatInviteId('');
    fetchAll();
  };

  const sendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatInvite || !chatText.trim()) return;
    const senderName =
      chatRole === 'farmer'
        ? activeChatInvite.farmerName
        : activeChatInvite.acceptedByVendorName || activeVendor?.vendorName || 'Vendor';
    try {
      const res = await fetch(`${API}/invites/${activeChatInvite.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderRole: chatRole, senderName, body: chatText.trim() }),
      });
      if (res.ok) {
        setChatText('');
        fetchMessages(activeChatInvite.id);
      } else {
        const d = await res.json();
        notify(d.detail || 'Message failed.', 'err');
      }
    } catch {
      notify('Could not send message.', 'err');
    }
  };

  const statusBadgeVariant = (st: LiveInvite['status']) =>
    st === 'ACCEPTED' ? 'good' : st === 'PENDING' ? 'warn' : 'risk';

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="LIVE · Real-Time Farmer ↔ Vendor Invite & Accept Hub"
        title={t('Farmer-to-Vendor Live Connectivity', 'किसान-वेंडर लाइव कनेक्टिविटी (इंवाइट व एक्सेप्ट)')}
        subtitle={t(
          'Zero fake or pre-saved vendor data. Farmer fills full details & sends a live invite → Vendor registers / opens invite → Vendor accepts → Live two-way chat opens.',
          'कोई नकली या पहले से सेव वेंडर नहीं। किसान पूरी जानकारी भरकर लाइव इंवाइट भेजे → वेंडर एक्सेप्ट करे → लाइव चैट शुरू हो।'
        )}
        actions={
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold border ${
                sseConnected
                  ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                  : 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${sseConnected ? 'animate-pulse text-[#059669]' : ''}`} />
              {sseConnected ? 'LIVE SSE Connected' : 'Auto-Sync (4.5s)'}
            </span>
            <button
              onClick={fetchAll}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-[#DCE4DC] px-3 py-1.5 text-xs font-bold text-[#0A2F1F] hover:bg-[#ECF1EC]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        }
      />

      <SolvedProblemsStrip
        problemNumbers={[14, 17, 18, 80, 81, 92, 109]}
        title="Real Invite-Accept Handshake, Zero Fake Listings, Direct Negotiation & Live Messaging"
      />

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            toast.kind === 'ok'
              ? 'border-[#C6E6CE] bg-[#E4F2E8] text-[#14532D]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {toast.kind === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Live DB KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Registered Real Vendors" value={`${vendors.length}`} hint="Self-registered only (0 fake)" icon={<Store className="h-4 w-4" />} tone="green" />
        <StatCard label="Pending Live Invites" value={`${pendingInvites.length}`} hint="Waiting for vendor acceptance" icon={<Send className="h-4 w-4" />} tone="amber" />
        <StatCard label="Accepted Connections" value={`${acceptedConnections.length}`} hint="Live chat unlocked" icon={<CheckCircle2 className="h-4 w-4" />} tone="sky" />
        <StatCard label="Total Saved Invites" value={`${invites.length}`} hint="Stored strictly in SQLite" icon={<MessageCircle className="h-4 w-4" />} tone="default" />
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC]">
        <button
          onClick={() => setTab('farmer')}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${tab === 'farmer' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
        >
          1. Farmer: Send Live Invite
        </button>
        <button
          onClick={() => setTab('vendor')}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors inline-flex items-center gap-1.5 ${tab === 'vendor' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
        >
          2. Vendor Portal: Register &amp; Accept
          {pendingInvites.length > 0 && (
            <span className="rounded-full bg-[#D97706] text-white px-1.5 py-0.5 text-[10px]">{pendingInvites.length}</span>
          )}
        </button>
        <button
          onClick={() => setTab('chat')}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors inline-flex items-center gap-1.5 ${tab === 'chat' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
        >
          3. Live Chat (Accepted)
          {acceptedConnections.length > 0 && (
            <span className="rounded-full bg-[#059669] text-white px-1.5 py-0.5 text-[10px]">{acceptedConnections.length}</span>
          )}
        </button>
      </div>

      {/* ────────────────── TAB 1: FARMER SEND LIVE INVITE ────────────────── */}
      {tab === 'farmer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Full Farmer Details Invite Form */}
          <div className="lg:col-span-7 space-y-4">
            <SectionCard
              title="Send Live Connection Invite (Full Farmer Details)"
              subtitle="Fill your own details below & invite either a registered vendor or any vendor by phone/email/code"
            >
              <form onSubmit={submitFarmerInvite} className="space-y-3.5 text-xs">
                {/* Target Vendor Selection or Manual Direct Invite */}
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-3 space-y-2.5">
                  <div className="font-extrabold text-[#0A2F1F]">Step A: Target Vendor (Optional — Leave blank for open invite link)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold">Vendor / Shop Name</label>
                      <input value={targetVendorName} onChange={(e) => { setTargetVendorName(e.target.value); setSelectedVendorId(''); }} placeholder="Enter vendor/shop name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">Vendor Phone / WhatsApp</label>
                      <input value={targetVendorPhone} onChange={(e) => setTargetVendorPhone(e.target.value)} placeholder="10-digit vendor phone" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">Vendor Email</label>
                      <input type="email" value={targetVendorEmail} onChange={(e) => setTargetVendorEmail(e.target.value)} placeholder="vendor@email.com" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                  </div>
                </div>

                {/* Full Farmer Biodata */}
                <div className="rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] p-3 space-y-2.5">
                  <div className="font-extrabold text-[#065F46]">Step B: Your Full Farmer Details</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold">Farmer Full Name *</label>
                      <input required value={farmerName} onChange={(e) => setFarmerName(e.target.value)} placeholder="Your real name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">Farmer Phone / WhatsApp *</label>
                      <input required value={farmerPhone} onChange={(e) => setFarmerPhone(e.target.value)} placeholder="10-digit mobile" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">Farmer Email</label>
                      <input type="email" value={farmerEmail} onChange={(e) => setFarmerEmail(e.target.value)} placeholder="optional@gmail.com" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="font-bold">Village / Gram</label>
                      <input value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">District / Zila</label>
                      <input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">State</label>
                      <input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                    <div>
                      <label className="font-bold">Field (Bigha)</label>
                      <input type="number" step="0.1" min="0" value={fieldBigha} onChange={(e) => setFieldBigha(e.target.value)} placeholder="e.g. 3.5" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#065F46] cursor-pointer">
                    <input type="checkbox" checked={attachGps} onChange={(e) => setAttachGps(e.target.checked)} className="accent-[#059669]" />
                    <MapPin className="h-3.5 w-3.5" />
                    {userGps
                      ? `Attach live GPS (${userGps.lat.toFixed(4)}, ${userGps.lng.toFixed(4)})`
                      : 'No GPS set yet (set in 3D View / GeoPulse to attach location)'}
                  </label>
                </div>

                {/* Deal / Requirement Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold">Vendor Category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold">
                      {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold">Connection Purpose</label>
                    <select value={inviteType} onChange={(e) => setInviteType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold">
                      <option value="sell_crop">Sell My Crop / Produce</option>
                      <option value="buy_inputs">Buy Seeds / Khad / Pesticide</option>
                      <option value="rent_machinery">Rent Tractor / Harvester / Drip</option>
                      <option value="transport">Book Transport / Trolley / Bags</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div className="sm:col-span-2">
                    <label className="font-bold">Crop / Item Requirement *</label>
                    <input required value={cropOrItem} onChange={(e) => setCropOrItem(e.target.value)} placeholder={`e.g. ${activeFarm.currentCrop} / DAP Bags / Drip Kit`} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                  </div>
                  <div>
                    <label className="font-bold">Quantity</label>
                    <input value={quantityLabel} onChange={(e) => setQuantityLabel(e.target.value)} placeholder="e.g. 50 Quintal / 10 Bags" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                  </div>
                  <div>
                    <label className="font-bold">Expected Rate (₹)</label>
                    <input type="number" min="0" value={expectedRateInr} onChange={(e) => setExpectedRateInr(e.target.value)} placeholder="e.g. 2500" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold">Preferred Date</label>
                    <input type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                  </div>
                  <div>
                    <label className="font-bold">Extra Note for Vendor</label>
                    <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Quality grade, moisture, pickup terms..." className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-3 text-xs font-extrabold text-white shadow disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {loading ? 'Sending Live Invite…' : 'Send Live Invite to Vendor'}
                </button>
              </form>

              {/* Newly Created Invite Share Card */}
              {lastCreatedInvite && (
                <div className="mt-4 rounded-xl border-2 border-[#059669] bg-[#ECFDF5] p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#065F46]">Live Invite Created! Share with Vendor to Accept:</span>
                    <span className="font-mono font-extrabold text-sm bg-white px-2.5 py-1 rounded-lg border border-[#6EE7B7] text-[#0A2F1F]">
                      {lastCreatedInvite.inviteCode}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => copyInviteLink(lastCreatedInvite.inviteCode)} className="inline-flex items-center gap-1 rounded-lg bg-[#0A2F1F] text-white px-3 py-1.5 font-bold">
                      <Copy className="h-3.5 w-3.5" /> Copy Invite Link
                    </button>
                    <a
                      href={`https://wa.me/${lastCreatedInvite.targetVendorPhone ? `91${lastCreatedInvite.targetVendorPhone}` : ''}?text=${encodeURIComponent(
                        `Namaste ${lastCreatedInvite.targetVendorName || 'Vendor'}! Farmer ${lastCreatedInvite.farmerName} (${lastCreatedInvite.farmerPhone}) sent you a live invite on Annadata AI.\nItem: ${lastCreatedInvite.cropOrItem} (${lastCreatedInvite.quantityLabel || 'TBD'})\nRate: ₹${lastCreatedInvite.expectedRateInr || 'Negotiable'}\nInvite Code: ${lastCreatedInvite.inviteCode}\nAccept here: ${window.location.origin}/vendors?invite=${lastCreatedInvite.inviteCode}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] text-white px-3 py-1.5 font-bold"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Share via WhatsApp
                    </a>
                    <button onClick={() => { setCodeLookup(lastCreatedInvite.inviteCode); setTab('vendor'); }} className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#059669] text-[#065F46] px-3 py-1.5 font-bold">
                      <ExternalLink className="h-3.5 w-3.5" /> Open in Vendor Portal
                    </button>
                  </div>
                </div>
              )}
            </SectionCard>
          </div>

          {/* Right: Real Registered Vendors + Sent Invites */}
          <div className="lg:col-span-5 space-y-4">
            <SectionCard
              title={`Real Registered Vendors (${vendors.length})`}
              subtitle="No fake/pre-saved vendors — only real shops that register live"
              right={
                <button onClick={() => setTab('vendor')} className="text-[11px] font-bold text-[#059669] hover:underline">
                  + Register Shop
                </button>
              }
            >
              <div className="flex flex-wrap gap-1.5 mb-3">
                {['All', ...CATEGORIES].map((c) => (
                  <button key={c} onClick={() => setCatFilter(c)} className={`rounded-full px-2.5 py-1 text-[10px] font-bold border ${catFilter === c ? 'bg-[#0A2F1F] text-white border-[#0A2F1F]' : 'bg-white text-[#46574E] border-[#DCE4DC]'}`}>
                    {c}
                  </button>
                ))}
              </div>
              {filteredVendors.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C7D3C7] bg-[#F8FAF8] p-4 text-center text-xs text-[#5B6D62] space-y-2">
                  <Store className="h-6 w-6 mx-auto text-[#94A39B]" />
                  <div className="font-bold text-[#0A2F1F]">No vendors registered yet</div>
                  <p>We do NOT pre-save fake vendor profiles. Either enter the vendor&apos;s phone/email on the left to send a live invite link, or register your vendor shop in the Vendor Portal tab.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {filteredVendors.map((v) => (
                    <div
                      key={v.id}
                      onClick={() => handleSelectVendor(v)}
                      className={`rounded-xl border p-3 text-xs cursor-pointer transition-all ${selectedVendorId === v.id ? 'border-[#059669] bg-[#ECFDF5]' : 'border-[#DCE4DC] bg-white hover:border-[#059669]'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[#0A2F1F]">{v.businessName}</strong>
                        <StatusBadge variant={v.isOnline ? 'good' : 'neutral'}>{v.isOnline ? 'Online' : 'Offline'}</StatusBadge>
                      </div>
                      <div className="text-[11px] text-[#46574E]">{v.vendorName} · {v.category} · +91 {v.phone}</div>
                      <div className="text-[10px] text-[#647369] mt-0.5">{[v.villageMarket, v.district, v.state].filter(Boolean).join(', ')} {v.licenseNo ? `· Lic: ${v.licenseNo}` : ''}</div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard title={`Sent Live Invites (${invites.length})`} subtitle="Status flips live the moment a vendor accepts or declines">
              {invites.length === 0 ? (
                <p className="text-xs text-[#5B6D62]">No live invites sent yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1 text-xs">
                  {invites.map((inv) => (
                    <div key={inv.id} className="rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-[#0A2F1F]">{inv.inviteCode}</span>
                        <StatusBadge variant={statusBadgeVariant(inv.status)}>{inv.status}</StatusBadge>
                      </div>
                      <div className="font-bold text-[#0F1F18]">{inv.cropOrItem} {inv.quantityLabel ? `· ${inv.quantityLabel}` : ''}</div>
                      <div className="text-[11px] text-[#46574E]">
                        Farmer: {inv.farmerName} ({inv.farmerPhone}) → Vendor: {inv.targetVendorName || inv.acceptedByVendorName || inv.targetVendorPhone || 'Open Invite'}
                      </div>
                      {inv.vendorCounterRateInr ? (
                        <div className="text-[11px] font-bold text-[#065F46]">Vendor Counter Rate: ₹{inv.vendorCounterRateInr}</div>
                      ) : null}
                      {inv.vendorResponseNote && (
                        <div className="text-[11px] italic text-[#46574E]">&ldquo;{inv.vendorResponseNote}&rdquo;</div>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button onClick={() => copyInviteLink(inv.inviteCode)} className="rounded-md bg-white border border-[#DCE4DC] px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1">
                          <Copy className="h-3 w-3" /> Link
                        </button>
                        {inv.status === 'ACCEPTED' && (
                          <button
                            onClick={() => { setActiveChatInviteId(inv.id); setChatRole('farmer'); setTab('chat'); }}
                            className="rounded-md bg-[#059669] text-white px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="h-3 w-3" /> Open Live Chat ({inv.messageCount})
                          </button>
                        )}
                        {inv.status === 'PENDING' && (
                          <button onClick={() => cancelInvite(inv.id)} className="rounded-md bg-amber-100 text-amber-800 px-2 py-1 text-[10px] font-bold">
                            Cancel
                          </button>
                        )}
                        <button onClick={() => deleteInvite(inv.id)} className="ml-auto rounded-md text-red-600 hover:bg-red-50 p-1" title="Delete invite">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {/* ────────────────── TAB 2: VENDOR PORTAL (REGISTER & ACCEPT) ────────────────── */}
      {tab === 'vendor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Vendor Real Self-Registration */}
          <SectionCard
            title="Vendor Self-Registration (Live Directory)"
            subtitle="Vendors register their own real shop here — nothing is pre-populated"
            className="lg:col-span-5"
            right={<UserPlus className="h-4 w-4 text-[#059669]" />}
          >
            <form onSubmit={submitVendorRegistration} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold">Owner / Vendor Name *</label>
                  <input required value={vName} onChange={(e) => setVName(e.target.value)} placeholder="Your real name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
                <div>
                  <label className="font-bold">Shop / Firm Name *</label>
                  <input required value={vBusiness} onChange={(e) => setVBusiness(e.target.value)} placeholder="Business name" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold">Category</label>
                  <select value={vCategory} onChange={(e) => setVCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-semibold">
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold">Mobile / WhatsApp *</label>
                  <input required value={vPhone} onChange={(e) => setVPhone(e.target.value)} placeholder="10-digit mobile" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold">Email</label>
                  <input type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} placeholder="shop@email.com" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
                <div>
                  <label className="font-bold">License / GST (Optional)</label>
                  <input value={vLicense} onChange={(e) => setVLicense(e.target.value)} placeholder="License / GST no" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold">Market</label>
                  <input value={vMarket} onChange={(e) => setVMarket(e.target.value)} placeholder="Market" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
                <div>
                  <label className="font-bold">District</label>
                  <input value={vDistrict} onChange={(e) => setVDistrict(e.target.value)} placeholder="District" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
                <div>
                  <label className="font-bold">State</label>
                  <input value={vState} onChange={(e) => setVState(e.target.value)} placeholder="State" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
                </div>
              </div>
              <div>
                <label className="font-bold">Items / Crops Handled (comma separated)</label>
                <input value={vSpecialties} onChange={(e) => setVSpecialties(e.target.value)} placeholder="e.g. Wheat, Urea, DAP, Drip Kits" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2" />
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-[#0A2F1F]">
                <input type="checkbox" checked={vDelivery} onChange={(e) => setVDelivery(e.target.checked)} className="accent-[#059669]" />
                Farm-gate delivery / pickup available
              </label>
              <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#059669] hover:bg-[#047857] py-2.5 text-xs font-extrabold text-white shadow">
                <ShieldCheck className="h-4 w-4 inline mr-1" /> Register My Vendor Profile Live
              </button>
            </form>
          </SectionCard>

          {/* Vendor Incoming Live Invites Inbox */}
          <div className="lg:col-span-7 space-y-4">
            <SectionCard
              title="Incoming Farmer Invites (Accept / Decline Live)"
              subtitle="Enter invite code (e.g. ANX-4K92) or phone to find an exact invite immediately"
            >
              <div className="flex flex-wrap gap-2 mb-4">
                <input
                  value={codeLookup}
                  onChange={(e) => setCodeLookup(e.target.value)}
                  placeholder="Filter by Invite Code (ANX-XXXX) or Phone..."
                  className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] rounded-xl border border-[#DCE4DC] bg-[#F8FAF8] px-3 py-2 text-xs font-bold"
                />
                {codeLookup && (
                  <button onClick={() => setCodeLookup('')} className="rounded-xl border border-[#DCE4DC] px-3 py-2 text-xs font-bold">
                    Show All
                  </button>
                )}
              </div>

              {visibleVendorInvites.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C7D3C7] p-6 text-center text-xs text-[#5B6D62]">
                  No incoming invites match right now. When a farmer fills their details and clicks &ldquo;Send Live Invite&rdquo;, it will appear here automatically in real time!
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {visibleVendorInvites.map((inv) => {
                    const draft = respondDrafts[inv.id] || { rate: '', note: '', name: '', phone: '' };
                    const setDraft = (patch: Partial<typeof draft>) =>
                      setRespondDrafts((prev) => ({ ...prev, [inv.id]: { ...draft, ...patch } }));
                    return (
                      <div key={inv.id} className="rounded-2xl border border-[#DCE4DC] bg-white p-4 space-y-2.5 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-sm text-[#0A2F1F]">{inv.inviteCode}</span>
                            <StatusBadge variant="info">{inv.category}</StatusBadge>
                          </div>
                          <StatusBadge variant={statusBadgeVariant(inv.status)}>{inv.status}</StatusBadge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-[#F4F7F4] p-3">
                          <div>
                            <div className="text-[10px] font-bold uppercase text-[#5B6D62]">Farmer Details</div>
                            <div className="font-extrabold text-[#0A2F1F]">{inv.farmerName}</div>
                            <div className="text-[11px]">Phone: <strong>+91 {inv.farmerPhone}</strong></div>
                            {inv.farmerEmail && <div className="text-[11px]">Email: {inv.farmerEmail}</div>}
                            <div className="text-[11px] text-[#46574E]">
                              {[inv.village, inv.district, inv.state].filter(Boolean).join(', ') || 'Location not specified'}
                              {inv.fieldBigha ? ` · ${inv.fieldBigha} Bigha` : ''}
                            </div>
                            {inv.gpsLat && inv.gpsLng && (
                              <a
                                href={`https://www.google.com/maps?q=${inv.gpsLat},${inv.gpsLng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0284C7] hover:underline mt-0.5"
                              >
                                <MapPin className="h-3 w-3" /> Open Farmer GPS on Map
                              </a>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase text-[#5B6D62]">Requirement / Offer</div>
                            <div className="font-extrabold text-[#065F46]">{inv.cropOrItem}</div>
                            <div className="text-[11px]">Qty: <strong>{inv.quantityLabel || 'TBD'}</strong></div>
                            <div className="text-[11px]">Expected Rate: <strong>{inv.expectedRateInr ? `₹${inv.expectedRateInr}` : 'Negotiable'}</strong></div>
                            {inv.preferredDate && <div className="text-[11px]">Date: {inv.preferredDate}</div>}
                            {inv.message && <div className="text-[11px] italic text-[#46574E] mt-0.5">&ldquo;{inv.message}&rdquo;</div>}
                          </div>
                        </div>

                        {inv.status === 'PENDING' ? (
                          <div className="space-y-2 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                value={draft.name}
                                onChange={(e) => setDraft({ name: e.target.value })}
                                placeholder={activeVendor ? activeVendor.vendorName : 'Your Vendor Name'}
                                className="rounded-lg border border-[#DCE4DC] px-2.5 py-1.5"
                              />
                              <input
                                type="number"
                                value={draft.rate}
                                onChange={(e) => setDraft({ rate: e.target.value })}
                                placeholder="Counter Rate ₹ (optional)"
                                className="rounded-lg border border-[#DCE4DC] px-2.5 py-1.5"
                              />
                              <input
                                value={draft.note}
                                onChange={(e) => setDraft({ note: e.target.value })}
                                placeholder="Delivery / pickup note"
                                className="rounded-lg border border-[#DCE4DC] px-2.5 py-1.5"
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => respondToInvite(inv, 'accept')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white px-4 py-2 font-extrabold shadow"
                              >
                                <CheckCircle2 className="h-4 w-4" /> Accept Invite &amp; Connect Live
                              </button>
                              <button
                                onClick={() => respondToInvite(inv, 'decline')}
                                className="inline-flex items-center gap-1 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 px-3.5 py-2 font-bold"
                              >
                                <XCircle className="h-4 w-4" /> Decline
                              </button>
                            </div>
                          </div>
                        ) : inv.status === 'ACCEPTED' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => { setActiveChatInviteId(inv.id); setChatRole('vendor'); setTab('chat'); }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] text-white px-3.5 py-2 font-bold"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> Open Live Chat ({inv.messageCount})
                            </button>
                            <a href={`tel:+91${inv.farmerPhone}`} className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4DC] px-3 py-2 font-bold">
                              <Phone className="h-3.5 w-3.5" /> Call Farmer
                            </a>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {/* ────────────────── TAB 3: LIVE TWO-WAY CHAT (ACCEPTED ONLY) ────────────────── */}
      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SectionCard title={`Accepted Connections (${acceptedConnections.length})`} subtitle="Live chat unlocks only after vendor accepts" className="lg:col-span-4">
            {acceptedConnections.length === 0 ? (
              <p className="text-xs text-[#5B6D62]">No accepted connections yet. Send an invite from Tab 1 and accept it in Tab 2 to unlock live two-way chat!</p>
            ) : (
              <div className="space-y-2 text-xs">
                {acceptedConnections.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveChatInviteId(c.id)}
                    className={`w-full text-left rounded-xl border p-3 transition-all ${
                      activeChatInvite?.id === c.id ? 'border-[#059669] bg-[#ECFDF5]' : 'border-[#DCE4DC] bg-white hover:bg-[#F4F7F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="font-mono text-[#0A2F1F]">{c.inviteCode}</strong>
                      <StatusBadge variant="good">CONNECTED</StatusBadge>
                    </div>
                    <div className="font-bold mt-1">{c.cropOrItem}</div>
                    <div className="text-[11px] text-[#46574E]">{c.farmerName} ↔ {c.acceptedByVendorName || c.targetVendorName}</div>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={activeChatInvite ? `Live Thread · ${activeChatInvite.inviteCode} (${activeChatInvite.cropOrItem})` : 'Live Message Thread'}
            subtitle={activeChatInvite ? `${activeChatInvite.farmerName} ↔ ${activeChatInvite.acceptedByVendorName || activeChatInvite.targetVendorName}` : 'Select an accepted connection'}
            className="lg:col-span-8"
            right={
              activeChatInvite && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-[#5B6D62]">Send as:</span>
                  <button onClick={() => setChatRole('farmer')} className={`rounded-full px-2.5 py-1 font-bold ${chatRole === 'farmer' ? 'bg-[#0A2F1F] text-white' : 'bg-[#ECF1EC]'}`}>
                    Farmer
                  </button>
                  <button onClick={() => setChatRole('vendor')} className={`rounded-full px-2.5 py-1 font-bold ${chatRole === 'vendor' ? 'bg-[#059669] text-white' : 'bg-[#ECF1EC]'}`}>
                    Vendor
                  </button>
                </div>
              )
            }
          >
            {!activeChatInvite ? (
              <div className="py-12 text-center text-xs text-[#5B6D62]">Select an accepted Farmer ↔ Vendor connection on the left to chat live.</div>
            ) : (
              <div className="flex flex-col h-[340px] sm:h-[420px]">
                <div className="flex flex-wrap items-center gap-2 pb-3 mb-3 border-b border-[#E5EBE5] text-[11px]">
                  <a href={`tel:+91${chatRole === 'farmer' ? activeChatInvite.acceptedByVendorPhone : activeChatInvite.farmerPhone}`} className="inline-flex items-center gap-1 rounded-lg bg-[#0A2F1F] text-white px-2.5 py-1 font-bold">
                    <Phone className="h-3 w-3" /> Call {chatRole === 'farmer' ? 'Vendor' : 'Farmer'}
                  </a>
                  <a
                    href={`https://wa.me/91${chatRole === 'farmer' ? activeChatInvite.acceptedByVendorPhone : activeChatInvite.farmerPhone}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-[#065F46] px-2.5 py-1 font-bold"
                  >
                    <MessageSquare className="h-3 w-3" /> WhatsApp
                  </a>
                  {activeChatInvite.vendorCounterRateInr ? (
                    <span className="ml-auto font-bold text-[#065F46]">Agreed/Counter Rate: ₹{activeChatInvite.vendorCounterRateInr}</span>
                  ) : null}
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {messages.map((m) => {
                    const isMine = m.senderRole === chatRole;
                    return (
                      <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${isMine ? 'bg-[#0A2F1F] text-white' : 'bg-[#F4F7F4] border border-[#DCE4DC] text-[#0F1F18]'}`}>
                          <div className={`text-[10px] font-bold mb-0.5 ${isMine ? 'text-[#A7F3D0]' : 'text-[#059669]'}`}>
                            {m.senderName} ({m.senderRole})
                          </div>
                          <div>{m.body}</div>
                          <div className={`text-[9px] mt-1 ${isMine ? 'text-white/60' : 'text-[#647369]'}`}>
                            {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={sendChatMessage} className="mt-3 pt-3 border-t border-[#E5EBE5] flex gap-2">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={`Type live message as ${chatRole}...`}
                    className="flex-1 rounded-xl border border-[#DCE4DC] bg-white px-3 py-2 text-xs focus:border-[#059669] focus:outline-none"
                  />
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white px-4 py-2 text-xs font-extrabold">
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
};
