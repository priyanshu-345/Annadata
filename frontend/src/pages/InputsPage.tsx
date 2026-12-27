import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { formatInr, PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { SolvedProblemsStrip } from '../components/SolvedProblemsStrip';
import { CameraUploadCapture } from '../components/CameraUploadCapture';

interface StoreProduct {
  id: string;
  name: string;
  brand: string;
  category: 'Seeds' | 'Khad / Fertilizer' | 'Bio-Pesticide' | 'Micronutrient' | 'Tools & Bags' | 'Irrigation Gear';
  unit: string;
  price: number;
  localAvg: number;
  fpoBulk: number;
  qrCode: string;
  license: string;
  subsidyEligible: boolean;
  searchQuery: string;
  officialUrl: string;
  officialLabel: string;
}

const FULL_CATALOG: StoreProduct[] = [
  { id: 'in-1', name: 'HD-3086 Certified Wheat Seed', brand: 'IARI / NSC Verified', category: 'Seeds', unit: '40 kg bag', price: 1580, localAvg: 1750, fpoBulk: 1460, qrCode: 'NSC-882419-UP', license: 'UP-SEED-2024-912', subsidyEligible: true, searchQuery: 'HD 3086 wheat seed agriculture', officialUrl: 'https://www.bighaat.com/search?q=wheat+seed', officialLabel: 'BigHaat' },
  { id: 'in-5', name: 'Kufri Pukhraj Seed Tubers', brand: 'CPRI Certified', category: 'Seeds', unit: '50 kg bag', price: 1850, localAvg: 2100, fpoBulk: 1710, qrCode: 'CPRI-KP-30112', license: 'UP-POT-2025-118', subsidyEligible: false, searchQuery: 'Kufri Pukhraj potato seed tubers', officialUrl: 'https://www.bighaat.com/search?q=potato+seed', officialLabel: 'BigHaat' },
  { id: 'in-7', name: 'Pusa Bold Mustard Seed', brand: 'NSC Certified', category: 'Seeds', unit: '2 kg pack', price: 320, localAvg: 390, fpoBulk: 290, qrCode: 'NSC-MST-1102', license: 'UP-SEED-2025-204', subsidyEligible: true, searchQuery: 'Pusa Bold mustard seed sarson', officialUrl: 'https://www.bighaat.com/search?q=mustard+seed', officialLabel: 'BigHaat' },
  { id: 'in-2', name: 'Nano Urea (Liquid)', brand: 'IFFCO Official', category: 'Khad / Fertilizer', unit: '500 ml bottle', price: 225, localAvg: 240, fpoBulk: 215, qrCode: 'IFF-NU-500-441', license: 'FCO-IN-1985-44', subsidyEligible: false, searchQuery: 'IFFCO Nano Urea liquid 500ml', officialUrl: 'https://www.iffcobazar.in/en/product/nano-urea-liquid', officialLabel: 'IFFCO Bazar' },
  { id: 'in-3', name: 'DAP Khad (18-46-0)', brand: 'KRIBHCO Subsidized', category: 'Khad / Fertilizer', unit: '50 kg bag', price: 1350, localAvg: 1390, fpoBulk: 1335, qrCode: 'KRB-DAP-99102', license: 'FCO-IN-DAP-19', subsidyEligible: true, searchQuery: 'DAP fertilizer 18-46-0 agriculture', officialUrl: 'https://www.iffcobazar.in/', officialLabel: 'IFFCO Bazar' },
  { id: 'in-8', name: 'Neem-Coated Urea (46% N)', brand: 'IFFCO Subsidized', category: 'Khad / Fertilizer', unit: '45 kg bag', price: 266, localAvg: 285, fpoBulk: 266, qrCode: 'IFF-UREA-45-90', license: 'FCO-IN-UREA-12', subsidyEligible: true, searchQuery: 'IFFCO neem coated urea fertilizer', officialUrl: 'https://www.iffcobazar.in/', officialLabel: 'IFFCO Bazar' },
  { id: 'in-9', name: 'Organic Vermicompost', brand: 'Awadh Bio-Farms', category: 'Khad / Fertilizer', unit: '50 kg bag', price: 420, localAvg: 520, fpoBulk: 370, qrCode: 'AWD-VRM-50-72', license: 'FCO-ORG-2024-88', subsidyEligible: true, searchQuery: 'organic vermicompost fertilizer 50kg', officialUrl: 'https://www.bighaat.com/search?q=vermicompost', officialLabel: 'BigHaat' },
  { id: 'in-4', name: 'Neem Oil 1500 ppm (Bio-IPM)', brand: 'BioKisan Agro', category: 'Bio-Pesticide', unit: '1 L bottle', price: 420, localAvg: 510, fpoBulk: 375, qrCode: 'BIO-NM-1500-77', license: 'CIBRC-BIO-2088', subsidyEligible: true, searchQuery: 'neem oil 1500 ppm agriculture 1L', officialUrl: 'https://www.bighaat.com/search?q=neem+oil+1500+ppm', officialLabel: 'BigHaat' },
  { id: 'in-6', name: 'Zinc Sulphate Monohydrate 33%', brand: 'Bharat Agri', category: 'Micronutrient', unit: '5 kg pack', price: 460, localAvg: 540, fpoBulk: 410, qrCode: 'BHA-ZN-33-091', license: 'FCO-MIC-7712', subsidyEligible: true, searchQuery: 'zinc sulphate monohydrate 33% fertilizer', officialUrl: 'https://www.bighaat.com/search?q=zinc+sulphate+33', officialLabel: 'BigHaat' },
  { id: 'in-10', name: 'Heavy-Duty Tarpaulin (18×12 ft)', brand: 'KisanShield UV', category: 'Tools & Bags', unit: '1 sheet', price: 890, localAvg: 1120, fpoBulk: 790, qrCode: 'KSH-TRP-1812', license: 'BIS-IS-7903', subsidyEligible: false, searchQuery: 'heavy duty waterproof tarpaulin 18x12 ft', officialUrl: 'https://www.bighaat.com/search?q=tarpaulin', officialLabel: 'BigHaat' },
  { id: 'in-11', name: 'Hermetic PICS Grain Bags (50 kg)', brand: 'Ganga Pack Tech', category: 'Tools & Bags', unit: 'Pack of 10', price: 950, localAvg: 1150, fpoBulk: 860, qrCode: 'GPT-PICS-10-44', license: 'BIS-PICS-2025', subsidyEligible: false, searchQuery: 'hermetic grain storage bags 50kg PICS', officialUrl: 'https://www.bighaat.com/search?q=grain+storage+bag', officialLabel: 'BigHaat' },
  { id: 'in-12', name: 'Battery Knapsack Sprayer (16 L)', brand: 'KisanPower Pro', category: 'Irrigation Gear', unit: '1 unit', price: 2450, localAvg: 2950, fpoBulk: 2220, qrCode: 'KPP-SPR-16L-88', license: 'SMAM-UP-2025', subsidyEligible: true, searchQuery: 'battery knapsack sprayer 16 litre agriculture', officialUrl: 'https://www.bighaat.com/search?q=battery+sprayer+16L', officialLabel: 'BigHaat' },
];

const buyLinks = (query: string) => {
  const q = encodeURIComponent(query);
  return {
    amazon: `https://www.amazon.in/s?k=${q}`,
    flipkart: `https://www.flipkart.com/search?q=${q}`,
    google: `https://www.google.com/search?tbm=shop&q=${q}`,
    bighaat: `https://www.bighaat.com/search?q=${q}`,
  };
};

interface CartItem {
  productId: string;
  qty: number;
}

interface OrderRecord {
  orderId: string;
  date: string;
  itemsSummary: string;
  totalInr: number;
  paymentMode: string;
  deliverySlot: string;
  status: string;
}

const ORDERS_KEY = 'annadata_material_orders_v1';

export const InputsPage: React.FC = () => {
  const { t, addLedgerEntry, activeFarm } = useApp();
  const { isAuthenticated } = useAuth();
  const [category, setCategory] = useState('All');
  const [onlineSearch, setOnlineSearch] = useState('');
  const [qrInput, setQrInput] = useState('NSC-882419-UP');
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [packetPhotoUrl, setPacketPhotoUrl] = useState<string | null>(null);
  const [packetMsg, setPacketMsg] = useState<string | null>(null);
  const [fpoBulkMode, setFpoBulkMode] = useState(true);
  const [deliverySlot, setDeliverySlot] = useState('Morning (7–10 AM · Village Hub)');
  const [paymentMode, setPaymentMode] = useState('Pay on Delivery (COD)');
  const [address, setAddress] = useState(`${activeFarm.village}, ${activeFarm.district}, UP`);
  const [landHoldAcres, setLandHoldAcres] = useState(activeFarm.areaAcres);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      const s = localStorage.getItem(ORDERS_KEY);
      if (s) return JSON.parse(s);
    } catch {}
    return [];
  });
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    apiRequest<{ orders: Array<{ id: string; created_at: string; items_summary: string; total_inr: number; payment_mode: string; delivery_slot: string; status: string }> }>('/orders')
      .then((res) => {
        if (res.orders.length > 0) {
          setOrders(
            res.orders.map((o) => ({
              orderId: o.id,
              date: o.created_at.slice(0, 10),
              itemsSummary: o.items_summary,
              totalInr: o.total_inr,
              paymentMode: o.payment_mode,
              deliverySlot: o.delivery_slot,
              status: o.status,
            }))
          );
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    } catch {}
  }, [orders]);

  const filtered = category === 'All' ? FULL_CATALOG : FULL_CATALOG.filter((i) => i.category === category);

  const unitPrice = (item: StoreProduct) => (fpoBulkMode ? item.fpoBulk : item.price);

  const addToCart = (id: string) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === id);
      if (existing) return prev.map((c) => (c.productId === id ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { productId: id, qty: 1 }];
    });
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.productId === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartDetails = cart
    .map((c) => {
      const p = FULL_CATALOG.find((x) => x.id === c.productId);
      return p ? { ...c, product: p, lineTotal: unitPrice(p) * c.qty, lineSaving: (p.localAvg - unitPrice(p)) * c.qty } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = cartDetails.reduce((a, b) => a + b.lineTotal, 0);
  const totalSavings = cartDetails.reduce((a, b) => a + b.lineSaving, 0);
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 2500 ? 0 : 80;
  const grandTotal = subtotal + deliveryFee;

  const verifyCode = () => {
    const match = FULL_CATALOG.find((i) => i.qrCode.toLowerCase() === qrInput.trim().toLowerCase());
    if (match) {
      setVerifyResult({
        ok: true,
        msg: `AUTHENTIC: ${match.name} (${match.brand}) · License ${match.license} verified in registry.`,
      });
    } else {
      setVerifyResult({
        ok: false,
        msg: 'UNVERIFIED BATCH CODE: Possible counterfeit or unregistered supplier. Do not purchase without invoice & license check.',
      });
    }
  };

  const placeOrder = async () => {
    if (cartDetails.length === 0) return;
    const summary = cartDetails.map((d) => `${d.qty}× ${d.product.name}`).join(', ');
    let orderId = `ANX-ORD-${Math.floor(10000 + Math.random() * 89999)}`;
    let persistedToApi = false;
    if (isAuthenticated) {
      try {
        const res = await apiRequest<{ orderId: string; status: string }>('/orders', {
          method: 'POST',
          body: JSON.stringify({ itemsSummary: summary, totalInr: grandTotal, paymentMode, deliverySlot, address }),
        });
        orderId = res.orderId;
        persistedToApi = true;
      } catch {}
    }
    const newOrder: OrderRecord = {
      orderId,
      date: new Date().toLocaleDateString('en-IN'),
      itemsSummary: summary,
      totalInr: grandTotal,
      paymentMode,
      deliverySlot,
      status: persistedToApi ? 'Confirmed (Saved to SQLite)' : 'Confirmed (Dispatch Scheduled)',
    };
    setOrders((prev) => [newOrder, ...prev]);
    addLedgerEntry({
      date: new Date().toISOString().slice(0, 10),
      category: cartDetails[0].product.category === 'Seeds' ? 'Seeds' : 'Fertilizer',
      type: 'expense',
      amountInr: grandTotal,
      plotId: activeFarm.id,
      note: `Online Booking ${orderId}: ${summary.slice(0, 60)}`,
    });
    setCart([]);
    setToast(`Order ${orderId} confirmed for ${formatInr(grandTotal)} (${paymentMode})${persistedToApi ? ' — saved in backend/annadata.db' : ''}!`);
    setTimeout(() => setToast(null), 5000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="Module 04 · Category B (Problems 11–20) · Online Material Store"
        title={t('Online Khad, Seeds & Farming Material Store', 'ऑनलाइन खाद, बीज व कृषि सामग्री बुकिंग')}
        subtitle={t(
          'Book certified seeds, Urea/DAP/Nano Urea, vermicompost, bio-pesticides, tarpaulins, hermetic grain bags & sprayers online with FPO bulk savings.',
          'प्रमाणित बीज, यूरिया/DAP/नैनो यूरिया, वर्मीकम्पोस्ट, दवा, तिरपाल, हरमेटिक बोरी और स्प्रेयर ऑनलाइन बुक करें।'
        )}
        actions={
          <button
            onClick={() => setFpoBulkMode(!fpoBulkMode)}
            className={`rounded-xl px-4 py-2 text-xs font-bold border transition-colors ${
              fpoBulkMode ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-[#14231B] border-[#DDD7C8]'
            }`}
          >
            FPO Bulk Pricing: {fpoBulkMode ? 'ON (Save ~10%)' : 'OFF'}
          </button>
        }
      />

      <SolvedProblemsStrip problemNumbers={[11, 12, 14, 15, 17, 18, 20]} title="Online Booking, Seeds, Khad, Anti-Fake QR, Price Comparison & Subsidies (#11–#20)" />

      {toast && (
        <div className="rounded-xl bg-[#E4F2E8] border border-[#C6E6CE] px-4 py-3 text-xs font-bold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Anti-Fake QR Verifier */}
      <SectionCard
        title="Fake Seed & Fertilizer Authenticity Verifier"
        subtitle="Enter batch QR code from packet (try: NSC-882419-UP, IFF-UREA-45-90, KRB-DAP-99102)"
        right={<ShieldCheck className="h-5 w-5 text-[#14532D]" />}
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            className="flex-1 rounded-lg border border-[#DDD7C8] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono font-semibold outline-none focus:border-[#14532D]"
          />
          <button onClick={verifyCode} className="rounded-lg bg-[#D97706] hover:bg-[#B45309] px-5 py-2 text-sm font-bold text-white">
            Verify Batch QR
          </button>
        </div>
        {verifyResult && (
          <div className={`mt-3 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-start gap-2 ${verifyResult.ok ? 'bg-[#E4F2E8] text-[#14532D] border border-[#C6E6CE]' : 'bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]'}`}>
            {verifyResult.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> : <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />}
            <span>{verifyResult.msg}</span>
          </div>
        )}
        <div className="mt-4 pt-4 border-t border-[#EFECE3]">
          <CameraUploadCapture
            title="Or Snap / Upload Seed or Khad Packet Photo"
            captureLabel="Capture Packet Label"
            heightClass="h-[150px]"
            previewUrl={packetPhotoUrl}
            onCapture={(p) => {
              setPacketPhotoUrl(p.dataUrl);
              setPacketMsg(`Captured from ${p.source}. Visually cross-check license & batch number against box above (production OCR reads QR/batch automatically).`);
            }}
          />
          {packetMsg && <div className="mt-2 text-[11px] font-semibold text-[#14532D]">{packetMsg}</div>}
        </div>
      </SectionCard>

      {/* Direct Online Price Compare & Search Bar (Amazon / Flipkart / Google / IFFCO Bazar / BigHaat) */}
      <SectionCard
        title={t('Direct Online Buy Search (Amazon, Flipkart, Google Shopping & Official Agri Stores)', 'अमेज़न, फ्लिपकार्ट, गूगल व सरकारी पोर्टल से सीधा खरीदें')}
        subtitle="Type any seed, fertilizer, pesticide, sprayer or tool — opens verified store search directly in a new tab"
        right={<ExternalLink className="h-4 w-4 text-[#059669]" />}
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#647369] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={onlineSearch}
              onChange={(e) => setOnlineSearch(e.target.value)}
              placeholder="e.g. IFFCO Nano Urea, Wheat Seed HD-3086, Drip Kit, Battery Sprayer..."
              className="w-full rounded-lg border border-[#DDD7C8] bg-[#FAF8F3] pl-9 pr-3 py-2 text-sm font-semibold outline-none focus:border-[#14532D]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(() => {
              const links = buyLinks(onlineSearch.trim() || 'agriculture seeds fertilizer india');
              return (
                <>
                  <a href={links.amazon} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#FF9900] hover:bg-[#E68A00] px-3 py-2 text-xs font-extrabold text-[#111827]">
                    Amazon <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href={links.flipkart} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#2874F0] hover:bg-[#1D5FD1] px-3 py-2 text-xs font-extrabold text-white">
                    Flipkart <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href={links.google} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#0F9D58] hover:bg-[#0B8043] px-3 py-2 text-xs font-extrabold text-white">
                    Google Shop <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href={links.bighaat} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] hover:bg-[#0A2F1F] px-3 py-2 text-xs font-extrabold text-white">
                    BigHaat <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href="https://www.iffcobazar.in/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#0369A1] hover:bg-[#075985] px-3 py-2 text-xs font-extrabold text-white">
                    IFFCO Bazar <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              );
            })()}
          </div>
        </div>
      </SectionCard>

      {/* Main Store + Booking Cart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap gap-2">
            {['All', 'Seeds', 'Khad / Fertilizer', 'Bio-Pesticide', 'Micronutrient', 'Tools & Bags', 'Irrigation Gear'].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                  category === cat ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-[#4A5A50] border-[#DDD7C8] hover:border-[#14532D]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filtered.map((item) => {
              const activePrice = unitPrice(item);
              const inCart = cart.find((c) => c.productId === item.id);
              const links = buyLinks(item.searchQuery);
              return (
                <div key={item.id} className="card-surface p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <StatusBadge variant="neutral">{item.category}</StatusBadge>
                      {item.subsidyEligible && <StatusBadge variant="good">Subsidy</StatusBadge>}
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-[#14231B]">{item.name}</h3>
                    <div className="text-[11px] text-[#647369]">{item.brand} · {item.unit}</div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between mb-2.5 tabular-nums">
                      <div>
                        <span className="text-lg font-extrabold text-[#14532D]">{formatInr(activePrice)}</span>
                        <span className="ml-1.5 text-[11px] text-[#7C8B81] line-through">{formatInr(item.localAvg)}</span>
                      </div>
                      <span className="text-[11px] font-bold text-[#B45309]">Save {formatInr(item.localAvg - activePrice)}</span>
                    </div>
                    {inCart ? (
                      <div className="flex items-center justify-between rounded-xl border border-[#14532D] bg-[#E4F2E8] p-1">
                        <button onClick={() => updateCartQty(item.id, -1)} className="h-8 w-8 rounded-lg bg-white text-[#14532D] flex items-center justify-center font-bold">
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-xs font-extrabold text-[#14532D] tabular-nums">{inCart.qty} in cart</span>
                        <button onClick={() => updateCartQty(item.id, 1)} className="h-8 w-8 rounded-lg bg-[#14532D] text-white flex items-center justify-center font-bold">
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => addToCart(item.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] py-2 text-xs font-bold text-white"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" /> Add to Booking Cart
                      </button>
                    )}

                    {/* Direct External Buy Links (Amazon / Flipkart / Google Shopping / Official Agri Store) */}
                    <div className="mt-2.5 pt-2.5 border-t border-[#EFECE3]">
                      <div className="text-[10px] font-bold text-[#5B6D62] mb-1.5">Buy Direct Online:</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-extrabold">
                        <a
                          href={links.amazon}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FFF7E6] border border-[#FF9900]/50 text-[#92400E] hover:bg-[#FF9900] hover:text-[#111827] py-1.5 transition-colors"
                        >
                          Amazon <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        <a
                          href={links.flipkart}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#EFF6FF] border border-[#2874F0]/40 text-[#1D4ED8] hover:bg-[#2874F0] hover:text-white py-1.5 transition-colors"
                        >
                          Flipkart <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        <a
                          href={links.google}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#ECFDF5] border border-[#0F9D58]/40 text-[#065F46] hover:bg-[#0F9D58] hover:text-white py-1.5 transition-colors"
                        >
                          Google <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        <a
                          href={item.officialUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F0F9FF] border border-[#0369A1]/40 text-[#075985] hover:bg-[#0369A1] hover:text-white py-1.5 transition-colors truncate px-1"
                        >
                          {item.officialLabel} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Booking Cart & Checkout */}
        <div className="lg:col-span-4 space-y-5">
          <SectionCard
            title={`Online Booking Cart (${cartDetails.reduce((a, b) => a + b.qty, 0)})`}
            subtitle="Free village delivery on orders ≥ ₹2,500"
            right={<ShoppingCart className="h-5 w-5 text-[#14532D]" />}
          >
            {cartDetails.length === 0 ? (
              <p className="text-xs text-[#647369] py-4 text-center">
                Cart empty — add khad, seeds, tarpaulins, bags, or sprayers to book online!
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {cartDetails.map((d) => (
                    <div key={d.productId} className="rounded-lg bg-[#FAF8F3] border border-[#E3DDD0] p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#14231B] truncate">{d.product.name}</div>
                        <div className="text-[11px] text-[#647369] tabular-nums">{d.qty} × {formatInr(unitPrice(d.product))}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <strong className="tabular-nums">{formatInr(d.lineTotal)}</strong>
                        <button onClick={() => updateCartQty(d.productId, -d.qty)} className="text-[#7C8B81] hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-[#EFECE3]">
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery village / farm gate" className="w-full rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-2" />
                  <select value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)} className="w-full rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-2 font-semibold">
                    <option>Morning (7–10 AM · Village Hub)</option>
                    <option>Evening (4–7 PM · Farm Gate)</option>
                    <option>FPO Bulk Pickup (Barabanki Rd)</option>
                  </select>
                  <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="w-full rounded-lg border border-[#DDD7C8] bg-white px-2.5 py-2 font-semibold">
                    <option>Pay on Delivery (COD)</option>
                    <option>UPI / PhonePe / GPay</option>
                    <option>FPO Crop Credit (Pay at Harvest)</option>
                  </select>
                </div>

                <div className="rounded-xl bg-[#0D2419] text-white p-3.5 space-y-1.5 tabular-nums">
                  <div className="flex justify-between"><span>Subtotal</span><span>{formatInr(subtotal)}</span></div>
                  <div className="flex justify-between text-emerald-300"><span>FPO Savings vs Local</span><span>-{formatInr(totalSavings)}</span></div>
                  <div className="flex justify-between"><span>Delivery</span><span>{deliveryFee === 0 ? 'FREE' : formatInr(deliveryFee)}</span></div>
                  <div className="flex justify-between pt-1.5 border-t border-white/15 text-sm font-extrabold text-[#FBBF24]">
                    <span>Total Payable</span><span>{formatInr(grandTotal)}</span>
                  </div>
                </div>

                <button onClick={placeOrder} className="w-full rounded-xl bg-[#D97706] hover:bg-[#B45309] py-3 text-xs font-bold text-white shadow">
                  Confirm Online Booking ({formatInr(grandTotal)})
                </button>
              </div>
            )}
          </SectionCard>

          <SectionCard title="My Material Bookings" subtitle="Saved locally on your device" right={<PackageCheck className="h-5 w-5 text-[#14532D]" />}>
            {orders.length === 0 ? (
              <p className="text-xs text-[#647369]">No bookings yet.</p>
            ) : (
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 text-xs">
                {orders.map((o) => (
                  <div key={o.orderId} className="rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#14532D]">{o.orderId}</span>
                      <StatusBadge variant="good">{o.status}</StatusBadge>
                    </div>
                    <div className="text-[#14231B] font-semibold mt-1">{o.itemsSummary}</div>
                    <div className="text-[11px] text-[#647369] mt-0.5 tabular-nums">{o.date} · {formatInr(o.totalInr)} · {o.paymentMode}</div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Subsidy Eligibility Checker */}
      <SectionCard
        title="Input & Material Subsidy Eligibility Checker (Problem #20)"
        subtitle="Check central/UP state schemes based on smallholder landholding"
        right={<Gift className="h-5 w-5 text-[#D97706]" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center text-xs">
          <div className="md:col-span-4">
            <div className="flex justify-between mb-1"><span className="font-bold">Total Landholding</span><strong>{landHoldAcres} acres ({(landHoldAcres * 0.4047).toFixed(2)} ha)</strong></div>
            <input type="range" min="0.5" max="12" step="0.5" value={landHoldAcres} onChange={(e) => setLandHoldAcres(Number(e.target.value))} className="w-full accent-[#14532D]" />
          </div>
          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { name: 'DBT Seed Subsidy (UP Agri)', ok: true, benefit: 'Up to 50% back via DBT on certified seeds' },
              { name: 'SMAM Sprayer / Machinery', ok: landHoldAcres <= 5, benefit: '40–50% subsidy on battery sprayers & drills' },
              { name: 'Nutrient-Based Khad Subsidy', ok: true, benefit: 'Built directly into Urea / DAP / SSP retail price' },
              { name: 'PM-KISAN Annual Support', ok: true, benefit: '₹6,000 / year in 3 installments' },
            ].map((sch) => (
              <div key={sch.name} className="rounded-xl border border-[#E3DDD0] bg-[#FAF8F3] p-3 flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-[#14231B]">{sch.name}</div>
                  <div className="text-[11px] text-[#4A5A50]">{sch.benefit}</div>
                </div>
                <StatusBadge variant={sch.ok ? 'good' : 'warn'}>{sch.ok ? 'Eligible' : 'Partial'}</StatusBadge>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
