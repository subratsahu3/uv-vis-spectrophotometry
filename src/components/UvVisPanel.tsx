import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Download, Plus, Sun, Trash2, Upload } from 'lucide-react';
import {
  analyzeBeerLambertCalibration,
  generateCalibrationStandards,
  simulateUvVisScan,
  UV_VIS_ANALYTES,
  type UvVisAnalyteId,
  type UvVisStandardPoint,
} from '../chem/uvVis';
import { linspace } from '../chem/mathUtils';
import { downloadTextFile, parseTwoColumnCsv } from '../utils/ioUtils';
import { ScientificPlot } from './ScientificPlot';

export function UvVisPanel() {
  const [analyteId, setAnalyteId] = useState<UvVisAnalyteId>('kmno4');
  const [pathLengthCm, setPathLengthCm] = useState(1.0);
  const [sampleConc, setSampleConc] = useState(0.25);
  const [strayLight, setStrayLight] = useState(0.001);
  const [standards, setStandards] = useState<UvVisStandardPoint[]>(() =>
    generateCalibrationStandards('kmno4', 1.0, 6, 0.004, 0.001)
  );
  const [unknownAbs, setUnknownAbs] = useState(0.465);
  const [dilutionFactor, setDilutionFactor] = useState(1);
  const [uploadedScan, setUploadedScan] = useState<{
    name: string;
    wavelengths: number[];
    absorbance: number[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const analyte = UV_VIS_ANALYTES[analyteId];

  const handleAnalyteChange = (newId: UvVisAnalyteId) => {
    setAnalyteId(newId);
    const next = UV_VIS_ANALYTES[newId];
    const mid = 0.5 * (next.defaultConcRange[0] + next.defaultConcRange[1]);
    setSampleConc(Number(mid.toFixed(3)));
    const pts = generateCalibrationStandards(newId, pathLengthCm, 6, 0.004, strayLight);
    setStandards(pts);
    setUnknownAbs(Number((pts[2]?.absorbance ?? 0.45).toFixed(3)));
    setUploadedScan(null);
  };

  const scan = useMemo(
    () =>
      uploadedScan
        ? uploadedScan
        : simulateUvVisScan(analyteId, sampleConc, {
            pathLengthCm,
            strayLightFraction: strayLight,
            noiseLevel: 0.003,
          }),
    [uploadedScan, analyteId, sampleConc, pathLengthCm, strayLight]
  );

  const cal = useMemo(
    () =>
      analyzeBeerLambertCalibration(
        standards,
        analyteId,
        pathLengthCm,
        unknownAbs,
        dilutionFactor
      ),
    [standards, analyteId, pathLengthCm, unknownAbs, dilutionFactor]
  );

  const maxC = Math.max(1e-6, ...standards.map((s) => s.concentration)) * 1.1;
  const fitX = linspace(0, maxC, 40);
  const fitY = fitX.map((c) => cal.regression.slope * c + cal.regression.intercept);

  const handleCsvUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseTwoColumnCsv(String(reader.result ?? ''));
      if (parsed.x.length >= 10) {
        setUploadedScan({ name: file.name, wavelengths: parsed.x, absorbance: parsed.y });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="module-grid">
      <aside className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Sun size={17} />
              2. UV-Vis Spectrophotometry
            </h2>
            <p className="panel-subtitle">Beer–Lambert law (A = εbc) &amp; calibration regression</p>
          </div>
        </div>

        <div className="control-group">
          <div className="control-label">
            <span>Chromophore / Analyte</span>
          </div>
          <select value={analyteId} onChange={(e) => handleAnalyteChange(e.target.value as UvVisAnalyteId)}>
            {(Object.keys(UV_VIS_ANALYTES) as UvVisAnalyteId[]).map((id) => (
              <option key={id} value={id}>
                {UV_VIS_ANALYTES[id].name} (λmax = {UV_VIS_ANALYTES[id].lambdaMaxNm} nm)
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <div className="control-label">
            <span>Scan Concentration ({analyte.defaultConcUnit})</span>
            <span className="control-value">
              {sampleConc.toFixed(2)} {analyte.defaultConcUnit}
            </span>
          </div>
          <input
            type="range"
            min={analyte.defaultConcRange[0] * 0.2}
            max={analyte.defaultConcRange[1] * 1.6}
            step={(analyte.defaultConcRange[1] - analyte.defaultConcRange[0]) / 40}
            value={sampleConc}
            onChange={(e) => setSampleConc(Number(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label">
            <span>Cuvette Path Length b</span>
            <span className="control-value">{pathLengthCm.toFixed(1)} cm</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={5.0}
            step={0.5}
            value={pathLengthCm}
            onChange={(e) => setPathLengthCm(Number(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label">
            <span>Stray Light Fraction (Beer-Lambert roll-off)</span>
            <span className="control-value">{(strayLight * 100).toFixed(2)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.02}
            step={0.001}
            value={strayLight}
            onChange={(e) => setStrayLight(Number(e.target.value))}
          />
        </div>

        <hr className="divider" />
        <div className="control-group">
          <div className="control-label">
            <span>Unknown Sample Absorbance @ λmax</span>
          </div>
          <input
            type="number"
            step={0.005}
            min={0}
            max={3.5}
            value={unknownAbs}
            onChange={(e) => setUnknownAbs(Number(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label">
            <span>Sample Dilution Factor (DF)</span>
          </div>
          <input
            type="number"
            step={1}
            min={1}
            max={1000}
            value={dilutionFactor}
            onChange={(e) => setDilutionFactor(Math.max(1, Number(e.target.value)))}
          />
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              setStandards(generateCalibrationStandards(analyteId, pathLengthCm, 6, 0.004, strayLight))
            }
          >
            Re-run Standards
          </button>
          <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden-input" onChange={handleCsvUpload} />
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            <Upload size={14} />
            Upload Scan
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const rows = [
                `# Analyte: ${analyte.name}, R2=${cal.regression.r2.toFixed(5)}`,
                `concentration_${analyte.defaultConcUnit},absorbance`,
                ...standards.map((s) => `${s.concentration},${s.absorbance}`),
              ];
              downloadTextFile(`uvvis_calibration_${analyteId}.csv`, rows.join('\n'));
            }}
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </aside>

      <div className="canvas-stack">
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Unknown Concentration</div>
            <div className="kpi-value" style={{ color: 'var(--accent-emerald)' }}>
              {cal.unknownConcentration.toFixed(3)} ± {cal.unknownCi95HalfWidth.toFixed(3)} {analyte.defaultConcUnit}
            </div>
            <div className="kpi-sub">95% CI (DF = {dilutionFactor}×)</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Calibration R²</div>
            <div className="kpi-value">{cal.regression.r2.toFixed(5)}</div>
            <div className="kpi-sub">
              m = {cal.regression.slope.toFixed(4)} / {analyte.defaultConcUnit}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Apparent ε (λmax)</div>
            <div className="kpi-value">{cal.apparentEpsilon.toFixed(0)}</div>
            <div className="kpi-sub">
              L·mol⁻¹·cm⁻¹ (Ref: {analyte.epsilonMax})
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">LOD / LOQ</div>
            <div className="kpi-value">
              {cal.lod.toFixed(3)} / {cal.loq.toFixed(3)}
            </div>
            <div className="kpi-sub">
              {analyte.defaultConcUnit} (3.3σ/m, 10σ/m)
            </div>
          </div>
        </div>

        <div className="two-col">
          <ScientificPlot
            title={`UV-Vis Absorption Scan (${uploadedScan ? uploadedScan.name : analyte.name})`}
            subtitle={`Peak λmax = ${analyte.lambdaMaxNm} nm · Path length b = ${pathLengthCm} cm`}
            xLabel="Wavelength (nm)"
            yLabel="Absorbance (AU)"
            series={[
              {
                label: `${analyte.formula} (${sampleConc} ${analyte.defaultConcUnit})`,
                x: scan.wavelengths,
                y: scan.absorbance,
                color: analyte.colorHex,
                mode: 'area',
              },
            ]}
            regions={[{ xStart: 380, xEnd: 750, color: 'rgba(167, 139, 250, 0.05)', label: 'Visible Region' }]}
            xMin={200}
            xMax={800}
            height={290}
            exportFilename={`uvvis_scan_${analyteId}.png`}
          />

          <ScientificPlot
            title="Beer–Lambert Calibration Curve"
            subtitle={`A = ${cal.regression.slope.toFixed(4)}·c + ${cal.regression.intercept.toFixed(4)}`}
            xLabel={`Concentration (${analyte.defaultConcUnit})`}
            yLabel="Absorbance @ λmax"
            series={[
              {
                label: 'OLS Linear Fit',
                x: fitX,
                y: fitY,
                color: '#38bdf8',
                lineWidth: 1.8,
              },
              {
                label: 'Calibration Standards',
                x: standards.map((s) => s.concentration),
                y: standards.map((s) => s.absorbance),
                color: '#fbbf24',
                mode: 'scatter',
                pointRadius: 4.5,
              },
            ]}
            markers={[
              {
                x: cal.unknownConcentration / Math.max(1, dilutionFactor),
                y: unknownAbs,
                label: 'Unknown',
                color: '#34d399',
              },
            ]}
            height={290}
            exportFilename={`uvvis_cal_${analyteId}.png`}
          />
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Calibration Standards Table (Editable)</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                setStandards((prev) => [
                  ...prev,
                  {
                    id: (prev[prev.length - 1]?.id ?? 0) + 1,
                    concentration: Number(((prev[prev.length - 1]?.concentration ?? 0) + 1).toFixed(3)),
                    absorbance: Number(((prev[prev.length - 1]?.absorbance ?? 0) + 0.1).toFixed(4)),
                  },
                ])
              }
            >
              <Plus size={13} />
              Add Standard
            </button>
          </div>
          {cal.beerLambertRangeWarning && (
            <p className="badge badge-warn" style={{ marginBottom: '0.65rem' }}>
              Absorbance &gt; 1.5 AU: non-linear stray-light deviation possible — consider dilution.
            </p>
          )}
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Concentration ({analyte.defaultConcUnit})</th>
                  <th>Measured Abs</th>
                  <th>Residual (AU)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {standards.map((s, idx) => (
                  <tr key={s.id}>
                    <td>{idx + 1}</td>
                    <td>
                      <input
                        type="number"
                        step="any"
                        value={s.concentration}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStandards((prev) =>
                            prev.map((row) => (row.id === s.id ? { ...row, concentration: v } : row))
                          );
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.001"
                        value={s.absorbance}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStandards((prev) =>
                            prev.map((row) => (row.id === s.id ? { ...row, absorbance: v } : row))
                          );
                        }}
                      />
                    </td>
                    <td>{(cal.regression.residuals[idx] ?? 0).toFixed(4)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-rose"
                        disabled={standards.length <= 3}
                        onClick={() => setStandards((prev) => prev.filter((row) => row.id !== s.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
