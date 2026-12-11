import { Bar } from 'react-chartjs-2';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Tooltip as ChartJsTooltip, Legend } from 'chart.js';
import { BarChart, Bar as RBar, XAxis, YAxis, Tooltip as RTooltip, ResponsiveContainer, LabelList } from 'recharts';
import { formatCurrency } from '../utils/dataProcessor';
import { getChartJsTooltipOptions, useChartTheme } from '../utils/uiTheme';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, ChartJsTooltip, Legend);

const RepeatUserAnalytics = ({ metrics }) => {
  const chartTheme = useChartTheme();

  if (!metrics || !metrics.repeatAnalytics || metrics.repeatAnalytics.totalRepeatUsers === 0) return null;

  const stats = metrics.repeatAnalytics;
  const totalUsers = stats.totalRepeatUsers + stats.totalSingleUsers;
  const repeatRate = totalUsers > 0 ? Math.round((stats.totalRepeatUsers / totalUsers) * 100) : 0;
  const totalVolume = stats.repeatVolume + stats.singleVolume;
  const repeatVolumePct = totalVolume > 0 ? Math.round((stats.repeatVolume / totalVolume) * 100) : 0;
  const crossCardPct = stats.totalRepeatUsers > 0 ? Math.round((stats.crossCardRepeatUsers / stats.totalRepeatUsers) * 100) : 0;

  const barChartData = {
    labels: ['1st Plan', '2nd Plan (Repeat)'],
    datasets: [
      {
        label: 'Average Ticket Size (Rs)',
        data: [stats.avgFirstTicket, stats.avgSecondTicket],
        backgroundColor: ['rgba(16, 185, 129, 0.58)', 'rgba(16, 185, 129, 0.92)'],
        borderColor: ['#34d399', '#34d399'],
        borderWidth: 1,
        yAxisID: 'y',
        borderRadius: 6
      },
      {
        label: 'Average EMI (Rs)',
        data: [stats.avgFirstEmi, stats.avgSecondEmi],
        backgroundColor: ['rgba(37, 99, 235, 0.58)', 'rgba(37, 99, 235, 0.92)'],
        borderColor: ['#3b82f6', '#3b82f6'],
        borderWidth: 1,
        yAxisID: 'y1',
        borderRadius: 6
      }
    ]
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: 20 },
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        labels: { color: chartTheme.axisTick, font: { family: 'Inter, sans-serif', size: 12 } }
      },
      tooltip: getChartJsTooltipOptions(chartTheme, {
        callbacks: {
          label: (context) => `${context.dataset.label}: ${formatCurrency(context.raw).replace('Rs. ', '₹')}`
        }
      })
    },
    scales: {
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        title: {
          display: true,
          text: 'Ticket Size (₹)',
          color: chartTheme.axisLabel,
          font: { size: 12, weight: '500' }
        },
        grid: { color: chartTheme.grid },
        border: { color: chartTheme.axisLine },
        ticks: { color: chartTheme.axisTick, callback: (value) => `₹${value/1000}K` }
      },
      y1: {
        type: 'linear',
        display: true,
        position: 'right',
        title: {
          display: true,
          text: 'EMI Amount (₹)',
          color: chartTheme.axisLabel,
          font: { size: 12, weight: '500' }
        },
        grid: { drawOnChartArea: false },
        border: { color: chartTheme.axisLine },
        ticks: { color: chartTheme.axisTick, callback: (value) => value >= 1000 ? `₹${value/1000}K` : `₹${value}` }
      },
      x: {
        title: {
          display: true,
          text: 'Plan Sequence',
          color: chartTheme.axisLabel,
          font: { size: 12, weight: '500' }
        },
        grid: { display: false },
        border: { color: chartTheme.axisLine },
        ticks: { color: chartTheme.axisTick, font: { weight: 'bold' } }
      }
    }
  };

  const portfolioData = [
    { name: 'Single-Plan Users', volume: stats.singleVolume, fill: 'var(--text-tertiary)' },
    { name: 'Repeat Users', volume: stats.repeatVolume, fill: 'var(--primary)' }
  ];

  const ticketIncreasePct = stats.avgFirstTicket > 0 ? 
    Math.round(((stats.avgSecondTicket - stats.avgFirstTicket) / stats.avgFirstTicket) * 100) : 0;
  
  return (
    <>
      <div className="col-span-12 glass-card animate-fade-in delay-2 flex-col">
        <div className="card-header">
          <h2 className="card-title">Repeat &amp; Cross-Sell Behaviour</h2>
          <p className="card-subtitle">Repeat conversion rate, cross-card adoption, return cadence and 1st-to-2nd plan upsell</p>
        </div>

        <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: '1.25rem' }}>
          <div className="metric-item">
            <span className="metric-label">Repeat Rate</span>
            <span className="metric-value text-blue">{repeatRate}%</span>
            <span className="metric-sub">{stats.totalRepeatUsers} of {totalUsers} users</span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Portfolio Share</span>
            <span className="metric-value text-purple">{repeatVolumePct}%</span>
            <span className="metric-sub">repeat cohort vol</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">Multi-card Users</span>
            <span className="metric-value" style={{ color: 'var(--accent-teal)' }}>
              {stats.multiCardUsers || 0}
            </span>
            <span className="metric-sub">{crossCardPct}% of repeat users (2+ cards)</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">Avg Return Time</span>
            <span className="metric-value" style={{ color: 'var(--amber)' }}>{stats.avgDaysBetweenPlans} days</span>
            <span className="metric-sub">before next plan</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">Ticket Shift</span>
            <span className="metric-value" style={{ color: ticketIncreasePct >= 0 ? 'var(--accent-teal)' : 'var(--accent-red)' }}>
              {ticketIncreasePct >= 0 ? '+' : ''}{ticketIncreasePct}%
            </span>
            <span className="metric-sub">on 2nd plan</span>
          </div>
        </div>
        
        <div className="insight-callout" style={{ marginTop: 0, marginBottom: '1rem' }}>
          <span className="insight-callout-icon"><TrendingUp size={15} /></span>
          <span className="insight-callout-text">
            <strong style={{ color: 'var(--text-primary)' }}>Upsell Dynamics:</strong> Repeat users wait an average of <strong>{stats.avgDaysBetweenPlans} days</strong> before returning. When they do, their ticket size {ticketIncreasePct >= 0 ? 'increases' : 'decreases'} by <strong>{Math.abs(ticketIncreasePct)}%</strong>. This small but mighty cohort of {repeatRate}% drives <strong>{repeatVolumePct}%</strong> of your total volume!
            {stats.crossCardRepeatUsers > 0 ? <> <strong>{stats.crossCardRepeatUsers}</strong> repeat users used a different card.</> : null}
          </span>
        </div>

      </div>

      <div className="col-span-6 glass-card animate-fade-in delay-3 flex-col">
        <div className="card-header">
          <h3 className="card-title">Behavioral Shift (1st vs 2nd Plan)</h3>
          <p className="card-subtitle">Average ticket size and monthly EMI progression</p>
        </div>
        <div style={{ height: '300px', width: '100%' }}>
          <Bar data={barChartData} options={barOptions} />
        </div>
      </div>

      <div className="col-span-6 glass-card animate-fade-in delay-3 flex-col">
        <div className="card-header">
          <h3 className="card-title">Portfolio Value by Cohort</h3>
          <p className="card-subtitle">Total converted value from single-plan vs repeat borrowers</p>
        </div>
        <div style={{ height: '300px', width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={portfolioData} layout="vertical" margin={{ top: 20, right: 86, left: 12, bottom: 20 }}>
              <XAxis type="number" hide />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} width={128} />
              <RTooltip cursor={{ fill: 'var(--chart-cursor-fill)' }} contentStyle={{ backgroundColor: 'var(--chart-tooltip-bg)', color: 'var(--chart-tooltip-body)', borderColor: 'var(--chart-tooltip-border)', borderRadius: 'var(--radius-md)' }} formatter={(val) => formatCurrency(val)} />
              <RBar dataKey="volume" radius={[0, 6, 6, 0]} barSize={38}>
                <LabelList dataKey="volume" position="right" formatter={(val) => formatCurrency(val)} fill="var(--text-primary)" fontSize={12} fontWeight={600} />
              </RBar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="col-span-12 animate-fade-in delay-3 flex-col">
        <details style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
          <summary style={{ padding: '14px 18px', fontWeight: 600, cursor: 'pointer', color: 'var(--text-primary)', outline: 'none' }}>
            Show detailed user-level pattern table
          </summary>
          <div style={{ padding: '16px', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{
              fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '6px',
              marginBottom: '0.75rem'
            }}>
              <ArrowRight size={13} /> Scroll table horizontally to view all sequence columns
            </div>
            <div className="table-scroll-wrap">
              <table className="top-bookings-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr>
                    <th>USER</th>
                    <th style={{ textAlign: 'right' }}>BOOKINGS</th>
                    <th style={{ textAlign: 'right' }}>PLANS</th>
                    <th style={{ textAlign: 'right' }}>CARDS</th>
                    <th style={{ textAlign: 'right' }}>TOTAL AMOUNT</th>
                    <th style={{ textAlign: 'center' }}>TENURE SEQUENCE</th>
                    <th style={{ textAlign: 'center' }}>CARD SEQUENCE</th>
                    <th style={{ textAlign: 'center' }}>PLATFORM</th>
                    <th style={{ textAlign: 'center' }}>DATE SEQUENCE</th>
                    <th style={{ textAlign: 'center' }}>TIME SEQUENCE</th>
                    <th>PATTERN</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.repeatUsersList && stats.repeatUsersList.map((user, idx) => (
                    <tr key={idx}>
                      <td>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)', fontFamily: 'monospace' }}>User {idx + 1}</div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: '600', color: 'var(--text-primary)' }}>{user.bookings}</td>
                      <td style={{ textAlign: 'right', fontWeight: '600', color: 'var(--text-primary)' }}>{user.planCount}</td>
                      <td style={{ textAlign: 'right', fontWeight: '600', color: user.cardCount > 1 ? 'var(--emerald)' : 'var(--text-primary)' }}>{user.cardCount}</td>
                      <td style={{ textAlign: 'right', fontWeight: '600', color: 'var(--primary-light)' }}>{formatCurrency(user.totalAmount).replace('Rs. ', '₹')}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="segment-tag">{user.tenureSequence}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="segment-tag">{user.cardSequence}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="segment-tag">{user.osSequence}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="segment-tag">{user.dates}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="segment-tag">{user.timeSequence}</span>
                      </td>
                      <td style={{ minWidth: '320px' }}>
                        <div style={{
                          fontSize: '0.8rem',
                          color: user.pattern.includes('Warning') ? 'var(--rose)' :
                                 user.pattern.includes('another card') ? 'var(--primary)' :
                                 user.pattern.includes('larger') ? 'var(--emerald)' :
                                 user.pattern.includes('smaller') ? 'var(--amber)' :
                                 'var(--text-secondary)',
                          lineHeight: '1.45',
                          padding: '0.45rem 0.6rem',
                          background: user.pattern.includes('Warning') ? 'var(--rose-bg)' :
                                      user.pattern.includes('another card') ? 'var(--primary-glow)' :
                                      'transparent',
                          borderRadius: '6px',
                          border: user.pattern.includes('Warning') ? '1px solid var(--rose-border)' :
                                  user.pattern.includes('another card') ? '1px solid var(--primary-border)' :
                                  'none'
                        }}>
                          {user.pattern}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </div>
    </>
  );
};

export default RepeatUserAnalytics;
