import { memo, useMemo, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';

const calcEmi = (principal, annualRate, tenure) => {
  const safeRate = Math.max(0, annualRate);
  const monthlyRate = safeRate / 1200;
  if (!monthlyRate || !tenure) return tenure ? principal / tenure : 0;
  const factor = Math.pow(1 + monthlyRate, tenure);
  return (principal * monthlyRate * factor) / (factor - 1);
};

const WhatIfSimulator = memo(({ rows = [] }) => {
  const [roiDelta, setRoiDelta] = useState(0);
  const [feeDelta, setFeeDelta] = useState(0);
  const [volumePct, setVolumePct] = useState(0);

  const isModified = roiDelta !== 0 || feeDelta !== 0 || volumePct !== 0;

  const { baseline, simulated } = useMemo(() => {
    if (!rows.length) {
      const empty = { principal: 0, interest: 0, fees: 0, revenue: 0, yieldPct: 0, avgEmi: 0, bookings: 0 };
      return { baseline: empty, simulated: empty };
    }

    let basePrincipal = 0;
    let baseInterest = 0;
    let baseFees = 0;
    let baseEmiSum = 0;

    let simInterestRaw = 0;
    let simFeesRaw = 0;
    let simEmiSum = 0;

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const principal = row.converted_amount || 0;
      const tenure = row.tenure || 12;
      const rate = row.interest_rate || 16;
      const fee = row.processing_fee || 0;
      const emi = row.emi_amount_per_month || calcEmi(principal, rate, tenure);
      const interest = row.total_interest_amount ?? Math.max(0, emi * tenure - principal);

      basePrincipal += principal;
      baseInterest += interest;
      baseFees += fee;
      baseEmiSum += emi;

      const nextRate = Math.max(4, Math.min(36, rate + roiDelta));
      const nextEmi = calcEmi(principal, nextRate, tenure);
      const nextInterest = Math.max(0, nextEmi * tenure - principal);
      const nextFee = Math.max(0, fee + feeDelta);

      simInterestRaw += nextInterest;
      simFeesRaw += nextFee;
      simEmiSum += nextEmi;
    }

    const volumeScale = 1 + volumePct / 100;
    const baseRevenue = baseInterest + baseFees;
    const simPrincipal = basePrincipal * volumeScale;
    const simInterest = simInterestRaw * volumeScale;
    const simFees = simFeesRaw * volumeScale;
    const simRevenue = simInterest + simFees;

    return {
      baseline: {
        bookings: rows.length,
        principal: basePrincipal,
        interest: baseInterest,
        fees: baseFees,
        revenue: baseRevenue,
        yieldPct: basePrincipal > 0 ? (baseRevenue / basePrincipal) * 100 : 0,
        avgEmi: baseEmiSum / rows.length,
      },
      simulated: {
        bookings: Math.round(rows.length * volumeScale),
        principal: simPrincipal,
        interest: simInterest,
        fees: simFees,
        revenue: simRevenue,
        yieldPct: simPrincipal > 0 ? (simRevenue / simPrincipal) * 100 : 0,
        avgEmi: simEmiSum / rows.length,
      },
    };
  }, [rows, roiDelta, feeDelta, volumePct]);

  if (!rows.length) return null;

  const revDelta = simulated.revenue - baseline.revenue;
  const revDeltaPct = baseline.revenue > 0 ? (revDelta / baseline.revenue) * 100 : 0;
  const yieldBpsDelta = Math.round((simulated.yieldPct - baseline.yieldPct) * 100);
  const emiDelta = simulated.avgEmi - baseline.avgEmi;
  const maxRevenue = Math.max(baseline.revenue, simulated.revenue, 1);

  return (
    <div className="w-full flex-col">
      <div className="matrix-card-toolbar" style={{ marginBottom: '1.25rem' }}>
        <div className="matrix-card-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
            <Calculator size={16} color="var(--primary)" />
            <h2 className="card-title" style={{ marginBottom: 0 }}>Pricing &amp; Yield Simulator</h2>
          </div>
          <p className="card-subtitle">
            Stress-test ROI pricing, flat processing fees, and conversion volume against the active portfolio slice.
          </p>
        </div>

        {isModified && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setRoiDelta(0);
              setFeeDelta(0);
              setVolumePct(0);
            }}
          >
            <RotateCcw size={14} />
            Reset scenario
          </button>
        )}
      </div>

      <div className="simulator-grid">
        <div className="simulator-controls">
          <div className="sim-slider-block">
            <div className="sim-slider-header">
              <label htmlFor="sim-roi">Interest Rate (ROI) Shift</label>
              <strong className={roiDelta > 0 ? 'text-emerald' : roiDelta < 0 ? 'text-rose' : ''}>
                {roiDelta > 0 ? `+${roiDelta.toFixed(2)}%` : `${roiDelta.toFixed(2)}%`}
              </strong>
            </div>
            <input
              id="sim-roi"
              type="range"
              className="simulator-slider"
              min={-3}
              max={3}
              step={0.25}
              value={roiDelta}
              onChange={(e) => setRoiDelta(Number(e.target.value))}
            />
            <div className="sim-slider-scale">
              <span>-3.0%</span>
              <span>0%</span>
              <span>+3.0%</span>
            </div>
          </div>

          <div className="sim-slider-block">
            <div className="sim-slider-header">
              <label htmlFor="sim-fee">Processing Fee Adjustment</label>
              <strong className={feeDelta > 0 ? 'text-emerald' : feeDelta < 0 ? 'text-rose' : ''}>
                {feeDelta > 0 ? `+₹${feeDelta}` : feeDelta < 0 ? `-₹${Math.abs(feeDelta)}` : '₹0'}
              </strong>
            </div>
            <input
              id="sim-fee"
              type="range"
              className="simulator-slider"
              min={-300}
              max={300}
              step={50}
              value={feeDelta}
              onChange={(e) => setFeeDelta(Number(e.target.value))}
            />
            <div className="sim-slider-scale">
              <span>-₹300</span>
              <span>₹0</span>
              <span>+₹300</span>
            </div>
          </div>

          <div className="sim-slider-block">
            <div className="sim-slider-header">
              <label htmlFor="sim-vol">Conversion Volume Change</label>
              <strong className={volumePct > 0 ? 'text-emerald' : volumePct < 0 ? 'text-rose' : ''}>
                {volumePct > 0 ? `+${volumePct}%` : `${volumePct}%`}
              </strong>
            </div>
            <input
              id="sim-vol"
              type="range"
              className="simulator-slider"
              min={-30}
              max={50}
              step={5}
              value={volumePct}
              onChange={(e) => setVolumePct(Number(e.target.value))}
            />
            <div className="sim-slider-scale">
              <span>-30%</span>
              <span>0%</span>
              <span>+50%</span>
            </div>
          </div>
        </div>

        <div className="simulator-results">
          <div className="sim-kpi-grid">
            <div className="metric-item">
              <span className="metric-label">Projected Revenue</span>
              <span className="metric-value text-emerald">{formatCurrency(simulated.revenue)}</span>
              <span className={`delta-pill ${revDelta >= 0 ? 'delta-pill--up' : 'delta-pill--down'}`}>
                {revDelta >= 0 ? '+' : '-'}{formatCurrency(Math.abs(revDelta))} ({revDeltaPct >= 0 ? '+' : ''}{revDeltaPct.toFixed(1)}%)
              </span>
            </div>

            <div className="metric-item">
              <span className="metric-label">Gross Yield</span>
              <span className="metric-value">{simulated.yieldPct.toFixed(2)}%</span>
              <span className={`delta-pill ${yieldBpsDelta >= 0 ? 'delta-pill--up' : 'delta-pill--down'}`}>
                {yieldBpsDelta >= 0 ? '+' : ''}{yieldBpsDelta} bps vs {baseline.yieldPct.toFixed(2)}%
              </span>
            </div>

            <div className="metric-item">
              <span className="metric-label">Avg Monthly EMI</span>
              <span className="metric-value text-primary">{formatCurrency(simulated.avgEmi)}/mo</span>
              <span className={`delta-pill ${emiDelta <= 0 ? 'delta-pill--up' : 'delta-pill--neutral'}`}>
                {emiDelta >= 0 ? '+' : '-'}{formatCurrency(Math.abs(emiDelta))}/mo impact
              </span>
            </div>

            <div className="metric-item">
              <span className="metric-label">Projected Bookings</span>
              <span className="metric-value">{simulated.bookings.toLocaleString('en-IN')}</span>
              <span className="metric-sub">
                Int {formatCurrency(simulated.interest)} · Fees {formatCurrency(simulated.fees)}
              </span>
            </div>
          </div>

          <div className="sim-compare-card">
            <div className="sim-compare-row">
              <span className="sim-compare-label">Baseline</span>
              <div className="sim-compare-track">
                <div
                  className="sim-compare-fill sim-compare-fill--base"
                  style={{ width: `${Math.round((baseline.revenue / maxRevenue) * 100)}%` }}
                />
              </div>
              <span className="sim-compare-val">{formatCurrency(baseline.revenue)}</span>
            </div>

            <div className="sim-compare-row">
              <span className="sim-compare-label">Simulated</span>
              <div className="sim-compare-track">
                <div
                  className="sim-compare-fill sim-compare-fill--sim"
                  style={{ width: `${Math.round((simulated.revenue / maxRevenue) * 100)}%` }}
                />
              </div>
              <span className="sim-compare-val">{formatCurrency(simulated.revenue)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

WhatIfSimulator.displayName = 'WhatIfSimulator';

export default WhatIfSimulator;
