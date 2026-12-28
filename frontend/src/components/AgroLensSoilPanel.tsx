import React, { useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Cpu, Satellite, Sparkles } from 'lucide-react';
import { SectionCard, StatusBadge } from './ui';
import { API_BASE_URL } from '../config/apiBase';

interface AgroLensStatus {
  repoPresent: boolean;
  modelsReady: boolean;
  datasetRows: number;
  datasetName: string;
  cvMetrics: Record<string, Record<string, { rmse: number; r2: number }>>;
  featureImportances: Record<string, Array<{ feature: string; importance: number }>>;
  copernicusConfigured: boolean;
  usgsConfigured: boolean;
  honestNote: string;
}

interface SpectralResp {
  indices: Record<string, number>;
  advisories: string[];
  disclaimer: string;
}

interface PredictResp {
  predictions: Record<string, { ensemble: number; RandomForest: number; GradientBoosting: number; RidgeLinear: number }>;
  unit: string;
}

interface Props {
  soilInputs: {
    ph: number;
    ec: number;
    organicCarbon: number;
    sulphur: number;
    zinc: number;
    iron: number;
    boron: number;
  };
}

const API = `${API_BASE_URL}/api/agrolens`;

export const AgroLensSoilPanel: React.FC<Props> = ({ soilInputs }) => {
  const [status, setStatus] = useState<AgroLensStatus | null>(null);
  const [target, setTarget] = useState<'N' | 'P' | 'K'>('N');
  const [cu, setCu] = useState(1.1);
  const [mn, setMn] = useState(3.2);
  const [pred, setPred] = useState<PredictResp | null>(null);

  const [bands, setBands] = useState({
    b02Blue: 0.05,
    b03Green: 0.08,
    b04Red: 0.07,
    b05RedEdge: 0.14,
    b08Nir: 0.36,
    b11Swir1: 0.21,
    b12Swir2: 0.12,
  });
  const [spectral, setSpectral] = useState<SpectralResp | null>(null);

  useEffect(() => {
    fetch(`${API}/status`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setStatus(d); }).catch(() => {});
  }, []);

  const runPredict = async () => {
    const res = await fetch(`${API}/predict-nutrients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pH: soilInputs.ph,
        EC: soilInputs.ec,
        OC: soilInputs.organicCarbon,
        S: soilInputs.sulphur,
        Zn: soilInputs.zinc,
        Fe: soilInputs.iron,
        Cu: cu,
        Mn: mn,
        B: soilInputs.boron,
      }),
    });
    if (res.ok) setPred(await res.json());
  };

  const runSpectral = async () => {
    const res = await fetch(`${API}/spectral-indices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bands),
    });
    if (res.ok) setSpectral(await res.json());
  };

  useEffect(() => {
    runSpectral();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#0D2419] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FDE68A] uppercase">
            <Satellite className="h-3.5 w-3.5" /> AgroLens-main Integrated inside Soil Intelligence
          </div>
          <h3 className="text-lg font-extrabold mt-1">Sentinel-2 Spectral Soil Indices &amp; Multi-Model NPK Ensemble</h3>
          <p className="text-xs text-[#C8DFD1] mt-1 max-w-2xl">
            {status?.honestNote || 'Loading AgroLens RandomForest + GradientBoosting + RidgeLinear ensemble on 880 real soil lab rows…'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <StatusBadge variant={status?.modelsReady ? 'good' : 'warn'}>
            <Cpu className="h-3 w-3" /> {status?.datasetRows ?? 880} Real Lab Rows
          </StatusBadge>
          <StatusBadge variant={status?.copernicusConfigured ? 'good' : 'warn'}>
            Copernicus API: {status?.copernicusConfigured ? 'Configured' : 'Needs .env Keys'}
          </StatusBadge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Multi-model Ensemble Prediction */}
        <SectionCard
          title="AgroLens Multi-Model Nutrient Ensemble (RF + GradBoost + Ridge)"
          subtitle="Uses your active Soil Lab pH, EC, OC, S, Zn, Fe, B sliders + Cu/Mn to cross-check N, P, K"
          className="lg:col-span-7"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end mb-4">
            <div>
              <label className="font-bold">Copper Cu (ppm)</label>
              <input type="number" step="0.1" value={cu} onChange={(e) => setCu(Number(e.target.value) || 1.1)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold" />
            </div>
            <div>
              <label className="font-bold">Manganese Mn (ppm)</label>
              <input type="number" step="0.1" value={mn} onChange={(e) => setMn(Number(e.target.value) || 3.2)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 font-bold" />
            </div>
            <button onClick={runPredict} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] py-2 font-extrabold text-white">
              <Sparkles className="h-4 w-4" /> Predict N / P / K
            </button>
          </div>

          {pred && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-xs tabular-nums">
              {(['N', 'P', 'K'] as const).map((k) => {
                const row = pred.predictions[k];
                return (
                  <div key={k} className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                    <div className="text-[11px] font-bold text-[#065F46]">Predicted {k} ({pred.unit})</div>
                    <div className="text-xl font-extrabold text-[#0A2F1F]">{row.ensemble}</div>
                    <div className="text-[10px] text-[#46574E] mt-1">
                      RF: {row.RandomForest} · GB: {row.GradientBoosting} · Ridge: {row.RidgeLinear}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {status?.cvMetrics && (
            <div className="overflow-x-auto text-xs">
              <table className="w-full">
                <thead className="bg-[#ECF1EC] text-[#3F5146]">
                  <tr>
                    <th className="p-2 text-left">Target</th>
                    <th className="p-2 text-right">RF RMSE / R²</th>
                    <th className="p-2 text-right">GradBoost RMSE / R²</th>
                    <th className="p-2 text-right">Ridge RMSE / R²</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF1EC] tabular-nums">
                  {(['N', 'P', 'K'] as const).map((k) => {
                    const m = status.cvMetrics[k];
                    if (!m) return null;
                    return (
                      <tr key={k} className={k === target ? 'bg-[#F0F9FF] font-bold' : ''} onClick={() => setTarget(k)}>
                        <td className="p-2 cursor-pointer text-[#0A2F1F]">{k} (5-Fold CV)</td>
                        <td className="p-2 text-right">{m.RandomForest.rmse} / {m.RandomForest.r2}</td>
                        <td className="p-2 text-right">{m.GradientBoosting.rmse} / {m.GradientBoosting.r2}</td>
                        <td className="p-2 text-right">{m.RidgeLinear.rmse} / {m.RidgeLinear.r2}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* Feature Importance (scripts/feature_importance.py) */}
        <SectionCard title={`AgroLens Feature Importance (${target})`} subtitle="Click N, P, or K row on left to switch target" className="lg:col-span-5">
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={status?.featureImportances?.[target] || []} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="feature" width={36} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="importance" fill="#059669" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Sentinel-2 Spectral Band Calculator */}
      <SectionCard
        title="Sentinel-2 Spectral Soil & Vegetation Index Calculator"
        subtitle="Ported from AgroLens satellite_utils/ — adjust reflectance bands (0.0–1.0) to compute NDVI, EVI, SAVI, NDRE, NDWI, BSI & Clay/Iron ratios"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs items-end">
          {[
            ['b02Blue', 'B02 Blue'],
            ['b03Green', 'B03 Green'],
            ['b04Red', 'B04 Red'],
            ['b05RedEdge', 'B05 RedEdge'],
            ['b08Nir', 'B08 NIR'],
            ['b11Swir1', 'B11 SWIR1'],
            ['b12Swir2', 'B12 SWIR2'],
          ].map(([key, lbl]) => (
            <div key={key}>
              <label className="font-bold text-[10px]">{lbl}</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="1"
                value={bands[key as keyof typeof bands]}
                onChange={(e) => setBands((prev) => ({ ...prev, [key]: Math.max(0.01, Math.min(1, Number(e.target.value) || 0.05)) }))}
                className="mt-1 w-full rounded-lg border border-[#DCE4DC] px-2 py-1.5 font-bold tabular-nums"
              />
            </div>
          ))}
          <button onClick={runSpectral} className="rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] py-2 font-extrabold text-white">
            Compute
          </button>
        </div>

        {spectral && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 text-center text-xs tabular-nums">
              {Object.entries(spectral.indices).map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2">
                  <div className="text-[9px] font-bold text-[#5B6D62] truncate">{k}</div>
                  <div className="font-extrabold text-[#0A2F1F]">{v}</div>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-xs text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-3">
              {spectral.advisories.map((a) => <div key={a}>• {a}</div>)}
            </div>
            <p className="text-[10px] text-[#5B6D62]">{spectral.disclaimer}</p>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
