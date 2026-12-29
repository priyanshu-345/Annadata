import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';

const CommandCenter = lazy(() => import('./pages/CommandCenter').then((m) => ({ default: m.CommandCenter })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const FarmProfilePage = lazy(() => import('./pages/FarmProfilePage').then((m) => ({ default: m.FarmProfilePage })));
const SoilIntelligencePage = lazy(() => import('./pages/SoilIntelligencePage').then((m) => ({ default: m.SoilIntelligencePage })));
const CropPlannerPage = lazy(() => import('./pages/CropPlannerPage').then((m) => ({ default: m.CropPlannerPage })));
const SeedFertilizerPage = lazy(() => import('./pages/SeedFertilizerPage').then((m) => ({ default: m.SeedFertilizerPage })));
const InputsPage = lazy(() => import('./pages/InputsPage').then((m) => ({ default: m.InputsPage })));
const WeatherPage = lazy(() => import('./pages/WeatherPage').then((m) => ({ default: m.WeatherPage })));
const IrrigationPage = lazy(() => import('./pages/IrrigationPage').then((m) => ({ default: m.IrrigationPage })));
const CropDoctorPage = lazy(() => import('./pages/CropDoctorPage').then((m) => ({ default: m.CropDoctorPage })));
const PestWeedPage = lazy(() => import('./pages/PestWeedPage').then((m) => ({ default: m.PestWeedPage })));
const MandiPage = lazy(() => import('./pages/MandiPage').then((m) => ({ default: m.MandiPage })));
const ExportImportPage = lazy(() => import('./pages/ExportImportPage').then((m) => ({ default: m.ExportImportPage })));
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const BoriCounterPage = lazy(() => import('./pages/BoriCounterPage').then((m) => ({ default: m.BoriCounterPage })));
const GpsFieldsMeasurePage = lazy(() => import('./pages/GpsFieldsMeasurePage').then((m) => ({ default: m.GpsFieldsMeasurePage })));
const GeoPulsePage = lazy(() => import('./pages/GeoPulsePage').then((m) => ({ default: m.GeoPulsePage })));
const VeridianTracePortalPage = lazy(() => import('./pages/VeridianTracePortalPage').then((m) => ({ default: m.VeridianTracePortalPage })));
const AnumaanPortalPage = lazy(() => import('./pages/AnumaanPortalPage').then((m) => ({ default: m.AnumaanPortalPage })));
const VendorConnectPage = lazy(() => import('./pages/VendorConnectPage').then((m) => ({ default: m.VendorConnectPage })));
const View3dPortalPage = lazy(() => import('./pages/View3dPortalPage').then((m) => ({ default: m.View3dPortalPage })));
const DairyIntelligencePage = lazy(() => import('./pages/DairyIntelligencePage').then((m) => ({ default: m.DairyIntelligencePage })));
const CropQualityGradingPage = lazy(() => import('./pages/CropQualityGradingPage').then((m) => ({ default: m.CropQualityGradingPage })));

const PageLoader = () => (
  <div className="flex items-center justify-center py-24 text-sm font-semibold text-[#0A2F1F]">
    <div className="h-5 w-5 rounded-full border-2 border-[#059669] border-t-transparent animate-spin mr-2.5" />
    Loading…
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Layout>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<CommandCenter />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/view" element={<View3dPortalPage />} />
                <Route path="/land-measurer" element={<GpsFieldsMeasurePage />} />
                <Route path="/gps-measure" element={<GpsFieldsMeasurePage />} />
                <Route path="/geopulse" element={<GeoPulsePage />} />
                <Route path="/veridian-trace" element={<VeridianTracePortalPage />} />
                <Route path="/anumaan" element={<AnumaanPortalPage />} />
                <Route path="/dairy" element={<DairyIntelligencePage />} />
                <Route path="/quality-grading" element={<CropQualityGradingPage />} />
                <Route path="/farm-profile" element={<FarmProfilePage />} />
                <Route path="/soil" element={<SoilIntelligencePage />} />
                <Route path="/crop-planner" element={<CropPlannerPage />} />
                <Route path="/seeds-fertilizer" element={<SeedFertilizerPage />} />
                <Route path="/inputs" element={<InputsPage />} />
                <Route path="/weather" element={<WeatherPage />} />
                <Route path="/irrigation" element={<IrrigationPage />} />
                <Route path="/crop-doctor" element={<CropDoctorPage />} />
                <Route path="/pest-weed" element={<PestWeedPage />} />
                <Route path="/bori-counter" element={<BoriCounterPage />} />
                <Route path="/mandi" element={<MandiPage />} />
                <Route path="/vendors" element={<VendorConnectPage />} />
                <Route path="/export" element={<ExportImportPage />} />
                <Route path="/assistant" element={<AssistantPage />} />

                {/* Clean redirects from removed duplicate/dev routes */}
                <Route path="/remote-sensing" element={<Navigate to="/view" replace />} />
                <Route path="/yield" element={<Navigate to="/crop-planner" replace />} />
                <Route path="/quality" element={<Navigate to="/quality-grading" replace />} />
                <Route path="/harvest" element={<Navigate to="/bori-counter" replace />} />
                <Route path="/marketplace" element={<Navigate to="/mandi" replace />} />
                <Route path="/problems" element={<Navigate to="/" replace />} />
                <Route path="/ml-lab" element={<Navigate to="/" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
