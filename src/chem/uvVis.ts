import {
  clamp,
  createRng,
  gaussian,
  gaussianRandom,
  linspace,
  olsLinearFit,
  type LinearRegressionResult,
} from './mathUtils';

export type UvVisAnalyteId =
  | 'kmno4'
  | 'methylene_blue'
  | 'methyl_orange'
  | 'cuso4'
  | 'caffeine'
  | 'paracetamol';

export interface UvVisBand {
  lambdaNm: number;
  relEpsilon: number; // relative to epsilonMax
  fwhmNm: number;
}

export interface UvVisAnalyte {
  id: UvVisAnalyteId;
  name: string;
  formula: string;
  lambdaMaxNm: number;
  epsilonMax: number; // L / (mol * cm)
  defaultConcUnit: 'uM' | 'mM';
  defaultConcRange: [number, number]; // in defaultConcUnit
  colorHex: string;
  bands: UvVisBand[];
}

export const UV_VIS_ANALYTES: Record<UvVisAnalyteId, UvVisAnalyte> = {
  kmno4: {
    id: 'kmno4',
    name: 'Potassium Permanganate',
    formula: 'KMnO4',
    lambdaMaxNm: 525,
    epsilonMax: 2450,
    defaultConcUnit: 'mM',
    defaultConcRange: [0.05, 0.5],
    colorHex: '#e879f9',
    bands: [
      { lambdaNm: 505, relEpsilon: 0.78, fwhmNm: 22 },
      { lambdaNm: 525, relEpsilon: 1.0, fwhmNm: 24 },
      { lambdaNm: 546, relEpsilon: 0.92, fwhmNm: 24 },
      { lambdaNm: 568, relEpsilon: 0.45, fwhmNm: 22 },
      { lambdaNm: 311, relEpsilon: 0.72, fwhmNm: 45 },
    ],
  },
  methylene_blue: {
    id: 'methylene_blue',
    name: 'Methylene Blue',
    formula: 'C16H18ClN3S',
    lambdaMaxNm: 664,
    epsilonMax: 74000,
    defaultConcUnit: 'uM',
    defaultConcRange: [2, 20],
    colorHex: '#38bdf8',
    bands: [
      { lambdaNm: 664, relEpsilon: 1.0, fwhmNm: 36 },
      { lambdaNm: 612, relEpsilon: 0.48, fwhmNm: 42 },
      { lambdaNm: 292, relEpsilon: 0.52, fwhmNm: 28 },
    ],
  },
  methyl_orange: {
    id: 'methyl_orange',
    name: 'Methyl Orange (pH 7)',
    formula: 'C14H14N3NaO3S',
    lambdaMaxNm: 464,
    epsilonMax: 27000,
    defaultConcUnit: 'uM',
    defaultConcRange: [5, 50],
    colorHex: '#fb923c',
    bands: [
      { lambdaNm: 464, relEpsilon: 1.0, fwhmNm: 68 },
      { lambdaNm: 272, relEpsilon: 0.46, fwhmNm: 36 },
    ],
  },
  cuso4: {
    id: 'cuso4',
    name: 'Copper(II) Sulfate',
    formula: 'CuSO4·5H2O',
    lambdaMaxNm: 780,
    epsilonMax: 12.2,
    defaultConcUnit: 'mM',
    defaultConcRange: [10, 100],
    colorHex: '#22d3ee',
    bands: [
      { lambdaNm: 780, relEpsilon: 1.0, fwhmNm: 155 },
      { lambdaNm: 245, relEpsilon: 0.32, fwhmNm: 40 },
    ],
  },
  caffeine: {
    id: 'caffeine',
    name: 'Caffeine (Aqueous)',
    formula: 'C8H10N4O2',
    lambdaMaxNm: 273,
    epsilonMax: 9740,
    defaultConcUnit: 'uM',
    defaultConcRange: [10, 120],
    colorHex: '#a78bfa',
    bands: [
      { lambdaNm: 273, relEpsilon: 1.0, fwhmNm: 28 },
      { lambdaNm: 205, relEpsilon: 1.85, fwhmNm: 24 },
    ],
  },
  paracetamol: {
    id: 'paracetamol',
    name: 'Paracetamol (Acetaminophen)',
    formula: 'C8H9NO2',
    lambdaMaxNm: 243,
    epsilonMax: 10200,
    defaultConcUnit: 'uM',
    defaultConcRange: [10, 120],
    colorHex: '#34d399',
    bands: [
      { lambdaNm: 243, relEpsilon: 1.0, fwhmNm: 30 },
      { lambdaNm: 202, relEpsilon: 0.9, fwhmNm: 22 },
    ],
  },
};

export interface UvVisStandardPoint {
  id: number;
  concentration: number; // in analyte's defaultConcUnit
  absorbance: number;
}

export function unitFactorToMolar(unit: 'uM' | 'mM'): number {
  return unit === 'uM' ? 1e-6 : 1e-3;
}

export function simulateUvVisScan(
  analyteId: UvVisAnalyteId,
  concentrationInUnit: number,
  options: {
    pathLengthCm?: number;
    strayLightFraction?: number; // e.g., 0.002 causes high-A Beer-Lambert roll-off
    noiseLevel?: number;
    seed?: number;
  } = {}
): { wavelengths: number[]; absorbance: number[]; transmittancePct: number[] } {
  const analyte = UV_VIS_ANALYTES[analyteId];
  const b = clamp(options.pathLengthCm ?? 1.0, 0.1, 10);
  const stray = clamp(options.strayLightFraction ?? 0.001, 0, 0.05);
  const noise = clamp(options.noiseLevel ?? 0.003, 0, 0.05);
  const cMolar = Math.max(0, concentrationInUnit) * unitFactorToMolar(analyte.defaultConcUnit);
  const rng = createRng(options.seed ?? 202);

  const wavelengths = linspace(200, 800, 301); // 2 nm step
  const absorbance = new Array<number>(wavelengths.length);
  const transmittancePct = new Array<number>(wavelengths.length);

  for (let i = 0; i < wavelengths.length; i++) {
    const wl = wavelengths[i];
    let eps = 0;
    for (const band of analyte.bands) {
      eps += analyte.epsilonMax * band.relEpsilon * gaussian(wl, band.lambdaNm, band.fwhmNm);
    }
    const idealA = eps * b * cMolar;
    // Stray light equation: A_meas = -log10((10^-A + s) / (1 + s))
    const measuredA =
      stray > 0
        ? -Math.log10((Math.pow(10, -idealA) + stray) / (1 + stray))
        : idealA;
    const noisyA = clamp(measuredA + noise * gaussianRandom(rng), 0, 4.0);
    absorbance[i] = noisyA;
    transmittancePct[i] = clamp(100 * Math.pow(10, -noisyA), 0.01, 100);
  }

  return { wavelengths, absorbance, transmittancePct };
}

export function generateCalibrationStandards(
  analyteId: UvVisAnalyteId,
  pathLengthCm = 1.0,
  numPoints = 6,
  noiseLevel = 0.004,
  strayLightFraction = 0.001
): UvVisStandardPoint[] {
  const analyte = UV_VIS_ANALYTES[analyteId];
  const [cMin, cMax] = analyte.defaultConcRange;
  const concs = linspace(cMin, cMax, numPoints);
  const rng = createRng(303);
  const f = unitFactorToMolar(analyte.defaultConcUnit);

  return concs.map((c, idx) => {
    const idealA = analyte.epsilonMax * pathLengthCm * (c * f);
    const measA =
      strayLightFraction > 0
        ? -Math.log10((Math.pow(10, -idealA) + strayLightFraction) / (1 + strayLightFraction))
        : idealA;
    return {
      id: idx + 1,
      concentration: Number(c.toFixed(3)),
      absorbance: Number(clamp(measA + noiseLevel * gaussianRandom(rng), 0, 4.0).toFixed(4)),
    };
  });
}

export interface CalibrationAnalysis {
  regression: LinearRegressionResult;
  apparentEpsilon: number; // L / (mol * cm)
  lod: number; // in analyte concentration unit
  loq: number;
  unknownConcentration: number; // corrected for dilution factor
  unknownCi95HalfWidth: number;
  beerLambertRangeWarning: boolean;
}

export function analyzeBeerLambertCalibration(
  standards: readonly UvVisStandardPoint[],
  analyteId: UvVisAnalyteId,
  pathLengthCm: number,
  unknownAbsorbance: number,
  dilutionFactor = 1
): CalibrationAnalysis {
  const valid = standards.filter(
    (s) => Number.isFinite(s.concentration) && Number.isFinite(s.absorbance)
  );
  const x = valid.map((s) => s.concentration);
  const y = valid.map((s) => s.absorbance);
  const regression = olsLinearFit(x, y);

  const analyte = UV_VIS_ANALYTES[analyteId];
  const unitFactor = unitFactorToMolar(analyte.defaultConcUnit);
  const b = Math.max(0.05, pathLengthCm);
  const apparentEpsilon = regression.slope / (b * unitFactor);

  const safeSlope = Math.max(1e-9, Math.abs(regression.slope));
  const lod = (3.3 * regression.residualStd) / safeSlope;
  const loq = (10 * regression.residualStd) / safeSlope;

  const rawConc =
    Math.abs(regression.slope) > 1e-9
      ? (unknownAbsorbance - regression.intercept) / regression.slope
      : 0;
  const df = Math.max(1, dilutionFactor);
  const unknownConcentration = Math.max(0, rawConc * df);

  // Approximate 95% confidence interval for inverse regression prediction
  const n = valid.length;
  const mx = n > 0 ? x.reduce((a, c) => a + c, 0) / n : 0;
  const sxx = x.reduce((a, c) => a + (c - mx) * (c - mx), 0);
  const tCrit = n <= 4 ? 3.18 : n <= 6 ? 2.78 : 2.31;
  const sePred =
    n > 2 && sxx > 1e-12
      ? (regression.residualStd / safeSlope) *
        Math.sqrt(1 + 1 / n + Math.pow(rawConc - mx, 2) / sxx)
      : 0;
  const unknownCi95HalfWidth = tCrit * sePred * df;

  return {
    regression,
    apparentEpsilon,
    lod,
    loq,
    unknownConcentration,
    unknownCi95HalfWidth,
    beerLambertRangeWarning: unknownAbsorbance > 1.5,
  };
}
