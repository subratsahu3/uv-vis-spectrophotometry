import { describe, expect, it } from 'vitest';
import { analyzeBeerLambertCalibration, generateCalibrationStandards, simulateUvVisScan } from './uvVis';

describe('UV-Vis Beer-Lambert Analysis', () => {
  it('recovers calibration slope, R^2 ~ 1, and unknown concentration', () => {
    const standards = generateCalibrationStandards('kmno4', 1.0, 6, 0.001, 0);
    const cal = analyzeBeerLambertCalibration(standards, 'kmno4', 1.0, 0.49, 2);
    expect(cal.regression.r2).toBeGreaterThan(0.999);
    expect(cal.apparentEpsilon).toBeCloseTo(2450, -2);
    expect(cal.unknownConcentration).toBeCloseTo(0.4, 2);
    expect(Math.max(...simulateUvVisScan('kmno4', 0.25).absorbance)).toBeGreaterThan(0.5);
  });
});
