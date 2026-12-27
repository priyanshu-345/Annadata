export type Language =
  | 'en'
  | 'hi'
  | 'pa'
  | 'mr'
  | 'bho'
  | 'gu'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'or'
  | 'ur';

export type UserRole = 'farmer' | 'fpo' | 'buyer' | 'expert' | 'exporter';

export interface GeoPoint {
  x: number; // percentage 0-100 on field canvas
  y: number;
  lat: number;
  lng: number;
}

export interface SoilMetrics {
  ph: number;
  nitrogen: number; // kg/ha
  phosphorus: number; // kg/ha
  potassium: number; // kg/ha
  organicCarbon: number; // %
  ec: number; // dS/m (salinity)
  moisture: number; // %
  texture: 'Loamy' | 'Clay' | 'Sandy Loam' | 'Black Cotton' | 'Silty';
  lastTestedDate: string;
  source: 'Lab Report (Soil Health Card)' | 'IoT Sensor + Lab' | 'Manual Entry';
}

export interface CropHistoryItem {
  season: string;
  year: number;
  crop: string;
  areaAcres: number;
  yieldQuintals: number;
  revenueInr: number;
  costInr: number;
  diseaseNotes?: string;
}

export interface FarmPlot {
  id: string;
  name: string;
  village: string;
  district: string;
  state: string;
  areaAcres: number;
  currentCrop: string;
  variety: string;
  sowingDate: string;
  waterSource: 'Tube-well' | 'Canal' | 'Drip + Borewell' | 'Rainfed' | 'Farm Pond';
  waterAvailability: 'High' | 'Medium' | 'Limited';
  gpsCenter: { lat: number; lng: number };
  polygon: GeoPoint[];
  ndvi: number;
  soil: SoilMetrics;
  history: CropHistoryItem[];
  shareLandDataWithBuyers: boolean;
}

export interface CropSpec {
  id: string;
  name: string;
  hindiName: string;
  season: 'Rabi' | 'Kharif' | 'Zaid' | 'Perennial';
  durationDays: number;
  idealPh: [number, number];
  waterNeed: 'Low' | 'Medium' | 'High';
  waterMm: number;
  preferredSoils: SoilMetrics['texture'][];
  baseYieldPerAcreQ: number; // quintals per acre
  costPerAcreInr: number;
  avgPricePerQ: number;
  mspPerQ?: number;
  exportPotential: 'High' | 'Medium' | 'Domestic';
  riskLevel: 'Low' | 'Moderate' | 'High';
  carbonScore: number; // 0-100 sustainability score
  npkTarget: { n: number; p: number; k: number }; // kg/acre
  intercropOptions: string[];
  nextRotation: string[];
}

export interface LedgerEntry {
  id: string;
  date: string;
  category: 'Seeds' | 'Fertilizer' | 'Pesticide' | 'Irrigation' | 'Labour' | 'Machinery' | 'Transport' | 'Storage' | 'Produce Sale' | 'Subsidy';
  type: 'expense' | 'income';
  amountInr: number;
  plotId: string;
  note: string;
}

export interface TraceabilityBatch {
  batchId: string;
  crop: string;
  variety: string;
  farmerName: string;
  fpoName?: string;
  district: string;
  harvestDate: string;
  quantityQ: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  moisturePct: number;
  pesticideRecord: string;
  storageTempC: string;
  certifications: string[];
  destination: string;
  status: 'Harvested' | 'Graded' | 'In Cold Storage' | 'Dispatched' | 'Export Cleared';
}

export interface ProblemSolution {
  no: number;
  categoryCode: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L';
  categoryName: string;
  problem: string;
  solution: string;
  aiTech: string;
  modulePath: string;
  moduleName: string;
}

export interface MandiQuote {
  id: string;
  mandiName: string;
  district: string;
  distanceKm: number;
  crop: string;
  variety: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  arrivalTonnes: number;
  trendPct: number;
  isEnam: boolean;
  updatedAt: string;
}

export interface BuyerProfile {
  id: string;
  name: string;
  type: 'FPO Aggregator' | 'Processor' | 'Wholesale Buyer' | 'Retail Chain' | 'Exporter';
  location: string;
  distanceKm: number;
  cropsInterested: string[];
  minGrade: 'A+' | 'A' | 'B' | 'C';
  offerPricePerQ: number;
  paymentDays: number;
  paymentReliabilityPct: number;
  verified: boolean;
  capacityQ: number;
}
