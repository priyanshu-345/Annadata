import React, { useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, MapPin, Navigation, Share2, Trash2, Upload } from 'lucide-react';
import { UserGpsPicker, useUserGps } from '../components/UserGpsPicker';
import { SmartLandMapper } from '../components/SmartLandMapper';
import { PageHeader, SectionCard, StatCard, StatusBadge } from '../components/ui';
import { API_BASE_URL } from '../config/apiBase';

interface GeoPoint {
  id: string;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  label: string;
  category: string;
  source: string;
  temp_c: number | null;
  weather_note: string;
  recorded_at: string;
}

interface Segment {
  type: 'stay' | 'trip';
  title: string;
  category: string;
  pointsCount: number;
  lat: number;
  lng: number;
  startAt: string;
  endAt: string;
  weatherNote: string;
  distanceM: number;
}

interface TimelineData {
  pointsCount: number;
  points: GeoPoint[];
  segments: Segment[];
  totalDistanceKm: number;
  staysCount: number;
  tripsCount: number;
  topPlaces: Array<{ name: string; visits: number }>;
  stackNote: string;
}

interface ShareRow {
  token: string;
  label: string;
  created_at: string;
  active: number;
}

const API = `${API_BASE_URL}/api/geopulse`;

export const GeoPulsePage: React.FC = () => {
  const { userGps, setUserGps } = useUserGps();
  const [gpTab, setGpTab] = useState<'mapper' | 'timeline'>('mapper');
  const [data, setData] = useState<TimelineData | null>(null);
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('field_visit');
  const [importFmt, setImportFmt] = useState<'geojson' | 'csv'>('csv');
  const [importText, setImportText] = useState('lat,lng,label,category\n');
  const [shareLabel, setShareLabel] = useState('KVK Advisor Read-Only');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  };

  const refresh = () => {
    fetch(`${API}/timeline`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setData(d); }).catch(() => {});
    fetch(`${API}/shares`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.shares) setShares(d.shares); }).catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, []);

  const logActiveGps = async () => {
    if (!userGps) {
      notify('Choose your GPS location above first.');
      return;
    }
    const res = await fetch(`${API}/points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: userGps.lat,
        lng: userGps.lng,
        accuracyM: userGps.accuracyM ?? null,
        label: label.trim() || userGps.label,
        category,
        source: userGps.source,
        enrichWeather: true,
      }),
    });
    if (res.ok) {
      setLabel('');
      refresh();
      notify('Logged GPS visit with live Open-Meteo weather enrichment!');
    }
  };

  const handleImport = async () => {
    const res = await fetch(`${API}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: importFmt, content: importText }),
    });
    if (res.ok) {
      const d = await res.json();
      refresh();
      notify(`Imported ${d.imported} GPS point(s)!`);
    } else {
      notify('Import failed — verify valid CSV headers (lat,lng,label) or GeoJSON FeatureCollection.');
    }
  };

  const createShare = async () => {
    const res = await fetch(`${API}/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: shareLabel }),
    });
    if (res.ok) {
      refresh();
      notify('Created revocable read-only share link!');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        moduleCode="GeoPulse · Smart GPS Land Measurement, Satellite Polygon & Timeline"
        title="GeoPulse — Google Satellite Land Mapper & Farm Timeline"
        subtitle="Option C enabled: Draw polygon corners directly on Google Satellite Map OR walk field edges with live GPS, calculate Acre/Hectare/Bigha/m², divide sub-plots, navigate, print PDF report & track farm trips."
        actions={
          <div className="flex rounded-xl bg-white border border-[#DCE4DC] p-1">
            <button
              onClick={() => setGpTab('mapper')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold ${gpTab === 'mapper' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}
            >
              1. Satellite Land Mapper
            </button>
            <button
              onClick={() => setGpTab('timeline')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold ${gpTab === 'timeline' ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E]'}`}
            >
              2. Trips, Export &amp; Shares
            </button>
          </div>
        }
      />

      {gpTab === 'mapper' && <SmartLandMapper />}

      {gpTab === 'timeline' && (
      <div className="space-y-6">
      <UserGpsPicker
        value={userGps}
        onSelect={setUserGps}
        onClear={() => setUserGps(null)}
        compact
        title="Active GPS Point to Log (Zero Default Coordinates)"
      />

      {toast && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-bold text-[#065F46]">{toast}</div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Logged GPS Points" value={String(data?.pointsCount ?? 0)} hint="Real farmer pins" icon={<MapPin className="h-4 w-4" />} tone="green" />
        <StatCard label="Total Trip Distance" value={`${data?.totalDistanceKm ?? 0} km`} hint="Haversine GPS path" icon={<Navigation className="h-4 w-4" />} tone="sky" />
        <StatCard label="Detected Stays" value={String(data?.staysCount ?? 0)} hint="Dwell clusters (≤180m)" tone="amber" />
        <StatCard label="Detected Trips" value={String(data?.tripsCount ?? 0)} hint="Between farm/mandi stops" tone="default" />
      </div>

      {/* Log Visit + Export Bar */}
      <SectionCard title="Log Real GPS Visit & Export Data" subtitle="Enriches each visit with live Open-Meteo weather automatically">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
          <div className="md:col-span-4">
            <label className="font-bold">Place / Field / Mandi Label</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. North Wheat Plot / Mandi Gate" className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-semibold" />
          </div>
          <div className="md:col-span-2">
            <label className="font-bold">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2.5 py-2 font-bold">
              <option value="field_visit">Field Visit</option>
              <option value="irrigation">Irrigation Check</option>
              <option value="mandi_trip">Mandi Trip</option>
              <option value="input_shop">Seed/Khad Shop</option>
            </select>
          </div>
          <button onClick={logActiveGps} className="md:col-span-3 rounded-xl bg-[#059669] hover:bg-[#047857] py-2.5 font-extrabold text-white">
            + Log Active GPS Visit
          </button>
          <div className="md:col-span-3 flex gap-1.5">
            {(['gpx', 'geojson', 'csv'] as const).map((fmt) => (
              <a
                key={fmt}
                href={`${API}/export/${fmt}`}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] hover:bg-[#ECF1EC] py-2.5 font-bold uppercase text-[#0A2F1F]"
              >
                <Download className="h-3.5 w-3.5" /> {fmt}
              </a>
            ))}
          </div>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="Automatic Stays & Trips Timeline" subtitle="Latest stops & movement routes detected from real GPS history" className="lg:col-span-7">
          {!data || data.segments.length === 0 ? (
            <p className="text-xs text-[#5B6D62] py-10 text-center">No GPS visits logged yet. Pick your location above and click <strong>+ Log Active GPS Visit</strong> (or log from GPS Fields Measure).</p>
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1 text-xs">
              {data.segments.map((seg, i) => (
                <div key={i} className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${seg.type === 'stay' ? 'bg-[#ECFDF5] border-[#A7F3D0]' : 'bg-[#F0F9FF] border-[#BAE6FD]'}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge variant={seg.type === 'stay' ? 'good' : 'info'}>{seg.type.toUpperCase()}</StatusBadge>
                      <span className="font-extrabold text-[#0A2F1F]">{seg.title}</span>
                    </div>
                    <div className="text-[11px] text-[#46574E] mt-1">
                      {new Date(seg.startAt).toLocaleString()} {seg.weatherNote ? `· ${seg.weatherNote}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-extrabold tabular-nums shrink-0 text-[#0A2F1F]">
                    {seg.type === 'trip' ? `${(seg.distanceM / 1000).toFixed(2)} km` : `${seg.pointsCount} pin(s)`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Top Visited Places Analytics" className="lg:col-span-5">
          {data && data.topPlaces.length > 0 ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topPlaces}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="visits" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-[#5B6D62] py-12 text-center">Visit analytics appear automatically once you log GPS pins.</p>
          )}
        </SectionCard>
      </div>

      {/* Bulk Import + Shareable Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard title="Bulk Import (GeoJSON / CSV)" className="lg:col-span-6">
          <div className="space-y-2 text-xs">
            <select value={importFmt} onChange={(e) => setImportFmt(e.target.value as 'geojson' | 'csv')} className="rounded-lg border border-[#DCE4DC] bg-white px-3 py-1.5 font-bold">
              <option value="csv">CSV (lat,lng,label,category)</option>
              <option value="geojson">GeoJSON FeatureCollection</option>
            </select>
            <textarea rows={3} value={importText} onChange={(e) => setImportText(e.target.value)} className="w-full rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2.5 font-mono text-[11px]" />
            <button onClick={handleImport} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] text-white px-4 py-2 font-extrabold">
              <Upload className="h-3.5 w-3.5" /> Import Points
            </button>
          </div>
        </SectionCard>

        <SectionCard title="Revocable Read-Only Share Links" right={<Share2 className="h-4 w-4 text-[#0284C7]" />} className="lg:col-span-6">
          <div className="flex gap-2 text-xs mb-3">
            <input value={shareLabel} onChange={(e) => setShareLabel(e.target.value)} className="flex-1 rounded-lg border border-[#DCE4DC] px-3 py-2 font-semibold" />
            <button onClick={createShare} className="rounded-xl bg-[#0284C7] text-white px-4 py-2 font-extrabold">+ Create Link</button>
          </div>
          <div className="space-y-1.5 max-h-[120px] overflow-y-auto text-xs">
            {shares.map((s) => (
              <div key={s.token} className="rounded-lg border border-[#DCE4DC] bg-[#F4F7F4] px-3 py-2 flex items-center justify-between gap-2">
                <div className="truncate">
                  <strong className="text-[#0A2F1F]">{s.label}</strong> · <code>/api/geopulse/shared/{s.token}</code>
                </div>
                {s.active ? (
                  <button
                    onClick={async () => { await fetch(`${API}/shares/${s.token}`, { method: 'DELETE' }); refresh(); }}
                    className="text-[#DC2626] font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" /> Revoke
                  </button>
                ) : (
                  <StatusBadge variant="neutral">Revoked</StatusBadge>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {data?.stackNote && (
        <p className="text-[11px] text-[#5B6D62]">
          <strong>Architecture note:</strong> {data.stackNote}
        </p>
      )}
      </div>
      )}
    </div>
  );
};
