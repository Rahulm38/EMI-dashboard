import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Label, LabelList } from 'recharts';
import DOMPurify from 'dompurify';
import { formatCurrency } from '../utils/dataProcessor';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const gap = data.iShare - data.pShare;
    return (
      <div className="chart-tooltip">
        <div className="tooltip-title">{label}</div>
        <div className="tooltip-item">
          <span className="tooltip-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--primary)' }} />
            Share of Principal
          </span>
          <span className="tooltip-value">{data.pShare.toFixed(1)}%</span>
        </div>
        <div className="tooltip-item">
          <span className="tooltip-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--emerald)' }} />
            Share of Interest
          </span>
          <span className="tooltip-value">{data.iShare.toFixed(1)}%</span>
        </div>
        <div className="tooltip-item">
          <span className="tooltip-label">Yield Gap</span>
          <span className="tooltip-value" style={{ color: gap >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
            {gap >= 0 ? '+' : ''}{gap.toFixed(1)}pt
          </span>
        </div>
      </div>
    );
  }
  return null;
};

const RevenueYieldCharts = ({ tenureData, roiData, summary, roiInsight }) => {
  if (!tenureData || tenureData.length === 0 || !roiData || roiData.length === 0) return null;

  let insightContent = null;
  let widest = null;
  tenureData.forEach((r) => {
    const gap = r.iShare - r.pShare;
    if (r.pShare > 0 && (!widest || Math.abs(gap) > Math.abs(widest.gap))) {
      widest = { ...r, gap };
    }
  });

  if (widest) {
    if (widest.gap > 0) {
      insightContent = `<strong>${widest.name}</strong> tenure contributes ${widest.pShare.toFixed(1)}% of principal but ${widest.iShare.toFixed(1)}% of interest, a <strong>+${widest.gap.toFixed(1)}pt yield premium</strong> driven by compounding over a longer term.`;
    } else {
      insightContent = `<strong>${widest.name}</strong> tenure contributes ${widest.pShare.toFixed(1)}% of principal but only ${widest.iShare.toFixed(1)}% of interest.`;
    }
  }

  const safeSummary = summary || {};

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <h2 className="card-title revenue-yield-title">Interest Income</h2>
        <p className="card-subtitle">Capital deployed vs interest returned across tenure and ROI bands</p>
      </div>
      <div className="revenue-stat-grid">
        <div className="metric-item revenue-stat-card">
          <span className="metric-label">Total Income (Int+Fee)</span>
          <span className="metric-value">
            {formatCurrency(safeSummary.totalInterestIncome || 0)}
          </span>
        </div>
        <div className="metric-item revenue-stat-card">
          <span className="metric-label">Interest Income</span>
          <span className="metric-value">
            {formatCurrency(safeSummary.totalInterest || 0)}
          </span>
        </div>
        <div className="metric-item revenue-stat-card">
          <span className="metric-label">Processing Fee</span>
          <span className="metric-value">
            {formatCurrency(safeSummary.totalProcessingFee || 0)}
          </span>
        </div>
        <div className="metric-item revenue-stat-card">
          <span className="metric-label">Income / Booking</span>
          <span className="metric-value">
            {formatCurrency(safeSummary.incomePerUser || 0)}
          </span>
        </div>
        <div className="metric-item revenue-stat-card">
          <span className="metric-label">Referral Users</span>
          <span className="metric-value">
            {safeSummary.referralCount || 0}/{safeSummary.totalBookings || 0}
          </span>
        </div>
      </div>

      <div className="revenue-chart-grid">
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <h3 className="revenue-chart-heading">By Tenure</h3>
          <div style={{ height: '300px', width: '100%' }}>
            <ResponsiveContainer>
              <BarChart data={tenureData} margin={{ top: 14, right: 16, left: 16, bottom: 26 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                >
                  <Label value="Tenure" offset={-14} position="insideBottom" fill="var(--chart-axis-label)" fontSize={11} />
                </XAxis>
                <YAxis
                  tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `${value}%`}
                  domain={[0, (dataMax) => Math.min(100, Math.ceil((dataMax + 10) / 10) * 10)]}
                >
                  <Label
                    value="Share (%)"
                    angle={-90}
                    position="insideLeft"
                    style={{ textAnchor: 'middle', fill: 'var(--chart-axis-label)' }}
                    dx={-10}
                    fontSize={11}
                  />
                </YAxis>
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--chart-cursor-fill)' }} />
                <Legend verticalAlign="top" align="left" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '14px' }} />
                <Bar name="Share of Principal" dataKey="pShare" fill="var(--primary)" fillOpacity={0.82} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="pShare" position="top" formatter={(v) => `${v.toFixed(0)}%`} fill="var(--text-secondary)" fontSize={10} />
                </Bar>
                <Bar name="Share of Interest" dataKey="iShare" fill="var(--emerald)" fillOpacity={0.85} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="iShare" position="top" formatter={(v) => `${v.toFixed(0)}%`} fill="var(--text-secondary)" fontSize={10} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {insightContent && (
            <div className="insight-callout" style={{ marginTop: '0.5rem' }}>
              <span className="insight-callout-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(insightContent) }} />
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <h3 className="revenue-chart-heading">By ROI Band</h3>
          <div style={{ height: '300px', width: '100%' }}>
            <ResponsiveContainer>
              <BarChart data={roiData} margin={{ top: 14, right: 16, left: 16, bottom: 26 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                >
                  <Label value="ROI Band" offset={-14} position="insideBottom" fill="var(--chart-axis-label)" fontSize={11} />
                </XAxis>
                <YAxis
                  tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `${value}%`}
                  domain={[0, (dataMax) => Math.min(100, Math.ceil((dataMax + 10) / 10) * 10)]}
                >
                  <Label
                    value="Share (%)"
                    angle={-90}
                    position="insideLeft"
                    style={{ textAnchor: 'middle', fill: 'var(--chart-axis-label)' }}
                    dx={-10}
                    fontSize={11}
                  />
                </YAxis>
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--chart-cursor-fill)' }} />
                <Legend verticalAlign="top" align="left" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '14px' }} />
                <Bar name="Share of Principal" dataKey="pShare" fill="var(--primary)" fillOpacity={0.82} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="pShare" position="top" formatter={(v) => `${v.toFixed(0)}%`} fill="var(--text-secondary)" fontSize={10} />
                </Bar>
                <Bar name="Share of Interest" dataKey="iShare" fill="var(--emerald)" fillOpacity={0.85} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="iShare" position="top" formatter={(v) => `${v.toFixed(0)}%`} fill="var(--text-secondary)" fontSize={10} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {roiInsight && (
            <div className="insight-callout" style={{ marginTop: '0.5rem' }}>
              <span className="insight-callout-text">
                <strong>ROI tolerance is real.</strong> {roiInsight}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RevenueYieldCharts;
