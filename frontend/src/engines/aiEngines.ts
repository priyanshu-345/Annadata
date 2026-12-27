import { CropSpec, FarmPlot, SoilMetrics } from '../types';
import { CROP_SPECS } from '../data/farmData';

export interface SoilAnalysisResult {
  score: number;
  grade: 'Optimal' | 'Good' | 'Moderate' | 'Needs Attention';
  ratings: {
    ph: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
    nitrogen: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
    phosphorus: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
    potassium: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
    organicCarbon: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
    ec: { label: string; status: 'good' | 'warn' | 'risk'; advice: string };
  };
  restorationPlan: string[];
  fertilizerPerAcre: {
    ureaKg: number;
    dapKg: number;
    mopKg: number;
    compostTonnes: number;
    estimatedCostInr: number;
  };
}

export function analyzeSoil(soil: SoilMetrics, targetCropName = 'Wheat'): SoilAnalysisResult {
  const crop = CROP_SPECS.find((c) => c.name.toLowerCase().includes(targetCropName.toLowerCase())) || CROP_SPECS[0];

  // pH scoring (20 pts)
  let phPts = 20;
  let phStatus: 'good' | 'warn' | 'risk' = 'good';
  let phLabel = 'Neutral / Balanced';
  let phAdvice = 'Ideal availability of macronutrients and micronutrients.';
  if (soil.ph < 5.8) {
    phPts = Math.max(4, 20 - (5.8 - soil.ph) * 10);
    phStatus = soil.ph < 5.2 ? 'risk' : 'warn';
    phLabel = 'Acidic';
    phAdvice = 'Apply agricultural lime (2–4 q/acre) before sowing to neutralize acidity.';
  } else if (soil.ph > 7.8) {
    phPts = Math.max(4, 20 - (soil.ph - 7.8) * 10);
    phStatus = soil.ph > 8.4 ? 'risk' : 'warn';
    phLabel = 'Alkaline';
    phAdvice = 'Incorporate gypsum + FYM/pressmud to improve micronutrient (Zn/Fe) uptake.';
  }

  // Nitrogen scoring (22 pts)
  let nPts = 22;
  let nStatus: 'good' | 'warn' | 'risk' = 'good';
  let nLabel = 'High';
  let nAdvice = 'Avoid excess urea to prevent lodging and nitrate leaching.';
  if (soil.nitrogen < 280) {
    nPts = soil.nitrogen < 200 ? 10 : 14;
    nStatus = soil.nitrogen < 200 ? 'risk' : 'warn';
    nLabel = 'Low';
    nAdvice = 'Split nitrogen into 3 doses (basal, CRI/vegetative, flowering) + include legumes in rotation.';
  } else if (soil.nitrogen <= 450) {
    nPts = 19;
    nLabel = 'Medium';
    nAdvice = 'Apply standard recommended dose split across growth stages.';
  }

  // Phosphorus scoring (16 pts)
  let pPts = 16;
  let pStatus: 'good' | 'warn' | 'risk' = 'good';
  let pLabel = 'High';
  let pAdvice = 'Maintenance P dose only; avoid over-applying DAP.';
  if (soil.phosphorus < 11) {
    pPts = 8;
    pStatus = 'risk';
    pLabel = 'Low';
    pAdvice = 'Place DAP/SSP in root zone as basal dose; pair with PSB bio-fertilizer.';
  } else if (soil.phosphorus <= 25) {
    pPts = 13;
    pStatus = 'warn';
    pLabel = 'Medium';
    pAdvice = 'Standard basal phosphorus placement recommended.';
  }

  // Potassium scoring (14 pts)
  let kPts = 14;
  let kStatus: 'good' | 'warn' | 'risk' = 'good';
  let kLabel = 'High';
  let kAdvice = 'Sufficient K reserves — supports grain filling and stress tolerance.';
  if (soil.potassium < 110) {
    kPts = 7;
    kStatus = 'risk';
    kLabel = 'Low';
    kAdvice = 'Add MOP (Muriate of Potash) to boost drought tolerance and fruit/tuber weight.';
  } else if (soil.potassium <= 250) {
    kPts = 12;
    pStatus = pStatus;
    kLabel = 'Medium';
    kAdvice = 'Apply light K dose especially for potato, mango, or grain crops.';
  }

  // Organic Carbon scoring (16 pts)
  let ocPts = 16;
  let ocStatus: 'good' | 'warn' | 'risk' = 'good';
  let ocLabel = 'Rich';
  let ocAdvice = 'Healthy microbial activity and moisture retention.';
  if (soil.organicCarbon < 0.5) {
    ocPts = soil.organicCarbon < 0.35 ? 6 : 10;
    ocStatus = soil.organicCarbon < 0.35 ? 'risk' : 'warn';
    ocLabel = 'Low';
    ocAdvice = 'Add 3–4 tonnes FYM/vermicompost per acre & sow dhaincha/moong green manure.';
  } else if (soil.organicCarbon <= 0.75) {
    ocPts = 13;
    ocStatus = 'warn';
    ocLabel = 'Medium';
    ocAdvice = 'Maintain crop residue mulching and compost to reach >0.75% OC.';
  }

  // Salinity EC scoring (12 pts)
  let ecPts = 12;
  let ecStatus: 'good' | 'warn' | 'risk' = 'good';
  let ecLabel = 'Normal';
  let ecAdvice = 'No salinity stress detected for sensitive crops.';
  if (soil.ec > 2.0) {
    ecPts = 4;
    ecStatus = 'risk';
    ecLabel = 'High Salinity';
    ecAdvice = 'Flush salts with good quality water, add gypsum, and switch to salt-tolerant varieties.';
  } else if (soil.ec > 1.0) {
    ecPts = 9;
    ecStatus = 'warn';
    ecLabel = 'Mild Salinity';
    ecAdvice = 'Monitor irrigation water EC and avoid chloride-heavy fertilizers.';
  }

  const score = Math.round(Math.min(100, Math.max(15, phPts + nPts + pPts + kPts + ocPts + ecPts)));
  const grade =
    score >= 80 ? 'Optimal' : score >= 65 ? 'Good' : score >= 50 ? 'Moderate' : 'Needs Attention';

  // Fertilizer dose calculator (kg/acre) based on deficit
  const nFactor = soil.nitrogen < 220 ? 1.15 : soil.nitrogen < 300 ? 1.0 : 0.8;
  const pFactor = soil.phosphorus < 12 ? 1.2 : soil.phosphorus < 25 ? 1.0 : 0.7;
  const kFactor = soil.potassium < 120 ? 1.2 : soil.potassium < 250 ? 0.9 : 0.4;

  const targetP = crop.npkTarget.p * pFactor;
  const targetK = crop.npkTarget.k * kFactor;
  const dapKg = Math.round(targetP / 0.46); // DAP is 46% P2O5, 18% N
  const nFromDap = dapKg * 0.18;
  const remainingN = Math.max(0, crop.npkTarget.n * nFactor - nFromDap);
  const ureaKg = Math.round(remainingN / 0.46); // Urea is 46% N
  const mopKg = Math.round(targetK / 0.6); // MOP is 60% K2O
  const compostTonnes = soil.organicCarbon < 0.5 ? 3.0 : soil.organicCarbon < 0.75 ? 1.5 : 0.8;
  const estimatedCostInr = Math.round(ureaKg * 6 + dapKg * 27 + mopKg * 34 + compostTonnes * 850);

  const restorationPlan: string[] = [];
  if (soil.nitrogen < 280) restorationPlan.push('Include Moong or Chickpea in next rotation cycle to fix atmospheric nitrogen naturally.');
  if (soil.organicCarbon < 0.5) restorationPlan.push('Apply 3 tonnes/acre well-decomposed FYM or vermicompost before primary tillage.');
  if (soil.ph > 7.8) restorationPlan.push('Add gypsum (2 q/acre) and avoid burning crop residues to prevent further alkalinity.');
  if (soil.ph < 5.8) restorationPlan.push('Split lime application 3 weeks before sowing with thorough incorporation.');
  if (soil.ec > 1.0) restorationPlan.push('Schedule pre-sowing leaching irrigation and test borewell water EC quarterly.');
  if (soil.phosphorus < 15) restorationPlan.push('Use PSB (Phosphate Solubilizing Bacteria) seed treatment to unlock soil phosphorus.');
  if (restorationPlan.length === 0) restorationPlan.push('Maintain balanced NPK + mulching to sustain long-term soil carbon and microbiome.');

  return {
    score,
    grade,
    ratings: {
      ph: { label: phLabel, status: phStatus, advice: phAdvice },
      nitrogen: { label: nLabel, status: nStatus, advice: nAdvice },
      phosphorus: { label: pLabel, status: pStatus, advice: pAdvice },
      potassium: { label: kLabel, status: kStatus, advice: kAdvice },
      organicCarbon: { label: ocLabel, status: ocStatus, advice: ocAdvice },
      ec: { label: ecLabel, status: ecStatus, advice: ecAdvice },
    },
    restorationPlan,
    fertilizerPerAcre: { ureaKg, dapKg, mopKg, compostTonnes, estimatedCostInr },
  };
}

export interface CropRecommendation {
  crop: CropSpec;
  suitabilityScore: number;
  expectedYieldQ: number;
  yieldLowQ: number;
  yieldHighQ: number;
  totalCostInr: number;
  expectedRevenueInr: number;
  expectedProfitInr: number;
  profitMarginPct: number;
  waterTotalMm: number;
  budgetFit: boolean;
  reasons: string[];
  caveats: string[];
}

export function recommendCrops(params: {
  areaAcres: number;
  soilTexture: SoilMetrics['texture'];
  ph: number;
  waterAvailability: FarmPlot['waterAvailability'];
  season: 'All' | 'Rabi' | 'Kharif' | 'Zaid' | 'Perennial';
  budgetInr: number;
}): CropRecommendation[] {
  const { areaAcres, soilTexture, ph, waterAvailability, season, budgetInr } = params;

  const filtered = season === 'All' ? CROP_SPECS : CROP_SPECS.filter((c) => c.season === season || c.season === 'Perennial');

  return filtered
    .map((crop) => {
      let score = 55;
      const reasons: string[] = [];
      const caveats: string[] = [];

      if (crop.preferredSoils.includes(soilTexture)) {
        score += 18;
        reasons.push(`Strong match for ${soilTexture} soil`);
      } else {
        score -= 8;
        caveats.push(`Sub-optimal soil texture (${soilTexture})`);
      }

      if (ph >= crop.idealPh[0] && ph <= crop.idealPh[1]) {
        score += 12;
        reasons.push(`pH ${ph.toFixed(1)} sits in ideal ${crop.idealPh[0]}–${crop.idealPh[1]} band`);
      } else {
        score -= 10;
        caveats.push(`pH ${ph.toFixed(1)} outside ideal ${crop.idealPh[0]}–${crop.idealPh[1]} range`);
      }

      if (waterAvailability === 'Limited' && crop.waterNeed === 'High') {
        score -= 24;
        caveats.push('High water demand conflicts with limited water availability');
      } else if (waterAvailability === 'Limited' && crop.waterNeed === 'Low') {
        score += 15;
        reasons.push('Low-water hardy crop suits limited irrigation');
      } else if (waterAvailability === 'Medium' && crop.waterNeed !== 'High') {
        score += 8;
        reasons.push('Fits medium irrigation capacity comfortably');
      } else if (waterAvailability === 'High') {
        score += 8;
        reasons.push('Adequate water supports peak yield potential');
      }

      const totalCostInr = Math.round(crop.costPerAcreInr * areaAcres);
      const budgetFit = totalCostInr <= budgetInr;
      if (budgetFit) {
        score += 8;
      } else {
        score -= 12;
        caveats.push(`Estimated cost ₹${totalCostInr.toLocaleString('en-IN')} exceeds ₹${budgetInr.toLocaleString('en-IN')} budget`);
      }

      if (crop.mspPerQ && crop.mspPerQ >= crop.avgPricePerQ * 0.96) {
        reasons.push(`MSP safety net: ₹${crop.mspPerQ.toLocaleString('en-IN')}/q`);
      }
      if (crop.exportPotential === 'High') {
        reasons.push('High export / value-addition demand');
      }

      const suitabilityScore = Math.max(25, Math.min(98, Math.round(score)));
      const factor = 0.78 + (suitabilityScore / 100) * 0.3;
      const expectedYieldQ = Number((crop.baseYieldPerAcreQ * areaAcres * factor).toFixed(1));
      const yieldLowQ = Number((expectedYieldQ * 0.86).toFixed(1));
      const yieldHighQ = Number((expectedYieldQ * 1.13).toFixed(1));
      const effectivePrice = crop.mspPerQ ? Math.max(crop.avgPricePerQ, crop.mspPerQ) : crop.avgPricePerQ;
      const expectedRevenueInr = Math.round(expectedYieldQ * effectivePrice);
      const expectedProfitInr = expectedRevenueInr - totalCostInr;
      const profitMarginPct = expectedRevenueInr > 0 ? Math.round((expectedProfitInr / expectedRevenueInr) * 100) : 0;

      return {
        crop,
        suitabilityScore,
        expectedYieldQ,
        yieldLowQ,
        yieldHighQ,
        totalCostInr,
        expectedRevenueInr,
        expectedProfitInr,
        profitMarginPct,
        waterTotalMm: crop.waterMm,
        budgetFit,
        reasons,
        caveats,
      };
    })
    .sort((a, b) => b.suitabilityScore - a.suitabilityScore || b.expectedProfitInr - a.expectedProfitInr);
}

export interface ChannelProfitOption {
  channel: string;
  tag: string;
  grossPricePerQ: number;
  grossRevenue: number;
  transportCost: number;
  loadingCost: number;
  commissionCost: number;
  storageCost: number;
  qualityDeduction: number;
  netProfit: number;
  netPerQ: number;
  paymentDays: number;
  riskLabel: 'Very Low' | 'Low' | 'Moderate';
  confidencePct: number;
}

export function optimizeMarketChannels(params: {
  cropName: string;
  quantityQ: number;
  localRate: number;
  wholesaleRate: number;
  fpoRate: number;
  futureForecastRate: number;
  distanceKm: number;
  monthsStored: number;
}): ChannelProfitOption[] {
  const { quantityQ, localRate, wholesaleRate, fpoRate, futureForecastRate, distanceKm, monthsStored } = params;

  const loadingPerQ = 32;
  const build = (
    channel: string,
    tag: string,
    price: number,
    distKm: number,
    commPct: number,
    storageMonths: number,
    qualityPct: number,
    paymentDays: number,
    riskLabel: ChannelProfitOption['riskLabel'],
    confidencePct: number
  ): ChannelProfitOption => {
    const grossRevenue = Math.round(price * quantityQ);
    const transportCost = Math.round(distKm * 1.45 * quantityQ + (distKm > 0 ? 450 : 0));
    const loadingCost = Math.round(loadingPerQ * quantityQ);
    const commissionCost = Math.round(grossRevenue * (commPct / 100));
    const storageCost = Math.round(storageMonths * 32 * quantityQ);
    const qualityDeduction = Math.round(grossRevenue * (qualityPct / 100));
    const netProfit = grossRevenue - transportCost - loadingCost - commissionCost - storageCost - qualityDeduction;
    return {
      channel,
      tag,
      grossPricePerQ: price,
      grossRevenue,
      transportCost,
      loadingCost,
      commissionCost,
      storageCost,
      qualityDeduction,
      netProfit,
      netPerQ: Math.round(netProfit / Math.max(1, quantityQ)),
      paymentDays,
      riskLabel,
      confidencePct,
    };
  };

  return [
    build('Local Mandi', 'Immediate Sale', localRate, 8, 2.5, 0, 1.5, 1, 'Low', 92),
    build('Nearby Wholesale Buyer', 'Direct Trade', wholesaleRate, distanceKm, 0, 0, 1.0, 5, 'Moderate', 84),
    build('FPO Bulk Pool', 'Collective Rate', fpoRate, 10, 0.5, 0, 0.5, 2, 'Very Low', 90),
    build(`Cold/Dry Storage + ${monthsStored}m Hold`, 'Forecast Strategy', futureForecastRate, 22, 0.8, monthsStored, 1.2, 3, 'Moderate', 72),
  ].sort((a, b) => b.netProfit - a.netProfit);
}

export interface DiseaseAnalysisResult {
  disease: string;
  hindiName: string;
  confidencePct: number;
  severity: 'Low' | 'Moderate' | 'High';
  needsExpertReview: boolean;
  metrics: {
    yellowRatioPct: number;
    brownRatioPct: number;
    healthyGreenPct: number;
    lesionScore: number;
  };
  symptoms: string;
  ipmSteps: string[];
  prevention: string[];
}

export function diagnoseFromColorMetrics(metrics: {
  yellowRatioPct: number;
  brownRatioPct: number;
  healthyGreenPct: number;
}): DiseaseAnalysisResult {
  const { yellowRatioPct, brownRatioPct, healthyGreenPct } = metrics;
  const lesionScore = Math.min(100, Math.round(brownRatioPct * 2.2 + yellowRatioPct * 0.9));

  if (brownRatioPct >= 14) {
    const conf = Math.min(93, Math.round(68 + brownRatioPct * 1.1));
    return {
      disease: 'Early Blight (Alternaria / Necrotic Spots)',
      hindiName: 'अगेती झुलसा / भूरे धब्बे',
      confidencePct: conf,
      severity: brownRatioPct > 24 ? 'High' : 'Moderate',
      needsExpertReview: conf < 75,
      metrics: { ...metrics, lesionScore },
      symptoms: 'Concentric dark brown necrotic lesions with surrounding chlorotic halo detected across leaf surface.',
      ipmSteps: [
        'Remove and destroy heavily infected lower leaves immediately; avoid composting them.',
        'Consult local KVK/agronomy expert before applying approved fungicide (e.g., Azoxystrobin or Mancozeb as per label).',
        'Use Neem oil 1500 ppm preventive spray (3 ml/L) on adjoining healthy rows.',
      ],
      prevention: [
        'Avoid overhead sprinkler irrigation during humid evenings to reduce leaf wetness.',
        'Follow 2–3 year crop rotation with non-solanaceous crops (e.g., Maize/Moong).',
      ],
    };
  }

  if (yellowRatioPct >= 18) {
    const conf = Math.min(89, Math.round(64 + yellowRatioPct * 0.9));
    return {
      disease: 'Yellow Chlorosis / Rust / Nitrogen Stress',
      hindiName: 'पीलापन / रतुआ या नाइट्रोजन कमी',
      confidencePct: conf,
      severity: yellowRatioPct > 32 ? 'High' : 'Moderate',
      needsExpertReview: conf < 75,
      metrics: { ...metrics, lesionScore },
      symptoms: 'Widespread yellowing (chlorosis) indicating possible nitrogen/zinc deficiency, waterlogging, or early stripe rust.',
      ipmSteps: [
        'Inspect underside of leaves for powdery yellow pustules (to distinguish Rust vs. Nitrogen deficiency).',
        'Check root-zone moisture: drain standing water or schedule foliar Urea 2% + Zinc spray if nutrient-stressed.',
        'Upload a second close-up photo in natural daylight if yellow streaks are present.',
      ],
      prevention: [
        'Use soil-test-based split nitrogen doses instead of single heavy urea applications.',
        'Select rust-resistant certified varieties such as HD-3086.',
      ],
    };
  }

  if (healthyGreenPct >= 55) {
    return {
      disease: 'Healthy Foliage — Low Stress Detected',
      hindiName: 'स्वस्थ पत्तियाँ — कम तनाव',
      confidencePct: 86,
      severity: 'Low',
      needsExpertReview: false,
      metrics: { ...metrics, lesionScore },
      symptoms: 'Predominantly vibrant chlorophyll signal with minimal necrotic or chlorotic clustering.',
      ipmSteps: [
        'No chemical spray recommended right now — continue routine weekly field scouting.',
        'Monitor pheromone/sticky traps for early pest arrival.',
      ],
      prevention: [
        'Maintain balanced soil moisture and avoid unnecessary preventive pesticide spraying.',
      ],
    };
  }

  return {
    disease: 'Inconclusive Pattern — Expert Verification Required',
    hindiName: 'अस्पष्ट संकेत — विशेषज्ञ जाँच आवश्यक',
    confidencePct: 54,
    severity: 'Moderate',
    needsExpertReview: true,
    metrics: { ...metrics, lesionScore },
    symptoms: 'Mixed background/lighting or overlapping stress signatures lowered model certainty below safe advisory threshold.',
    ipmSteps: [
      'Do NOT spray any chemical solely based on this low-confidence result.',
      'Capture a clear photo of a single leaf against a plain background in bright morning light.',
      'Send this case to an Annadata Agronomy Expert or nearest KVK center for confirmation.',
    ],
    prevention: [
      'Record plot moisture and recent weather alongside field photos for accurate diagnosis.',
    ],
  };
}

export function generateEarlyWarnings(plot: FarmPlot): Array<{ id: string; level: 'high' | 'medium' | 'info'; title: string; message: string; action: string; link: string }> {
  const alerts: Array<{ id: string; level: 'high' | 'medium' | 'info'; title: string; message: string; action: string; link: string }> = [];
  if (plot.soil.moisture < 38) {
    alerts.push({
      id: 'aw-moisture',
      level: 'high',
      title: 'Elevated Moisture-Stress Risk',
      message: `${plot.name} soil moisture dipped to ${plot.soil.moisture}% (below optimal 42% threshold for ${plot.currentCrop}).`,
      action: 'Review Irrigation Schedule',
      link: '/irrigation',
    });
  }
  if (plot.soil.nitrogen < 220) {
    alerts.push({
      id: 'aw-n',
      level: 'medium',
      title: 'Low Soil Nitrogen Detected',
      message: `Nitrogen is ${plot.soil.nitrogen} kg/ha. Split top-dressing recommended before peak tillering/vegetative stage.`,
      action: 'Open Fertilizer Calculator',
      link: '/soil',
    });
  }
  if (plot.ndvi < 0.68) {
    alerts.push({
      id: 'aw-ndvi',
      level: 'medium',
      title: 'Satellite Canopy Vigour Dip',
      message: `NDVI index (${plot.ndvi.toFixed(2)}) shows slight patch variability. Inspect south-west plot corner.`,
      action: 'Inspect Satellite View',
      link: '/remote-sensing',
    });
  }
  alerts.push({
    id: 'aw-frost',
    level: 'info',
    title: 'Spray Hold Window · Wed Rain Forecast',
    message: '68% rain probability expected mid-week with min temp dipping to 6°C on Thursday. Postpone foliar spray.',
    action: 'View Weather Radar',
    link: '/weather',
  });
  return alerts;
}
