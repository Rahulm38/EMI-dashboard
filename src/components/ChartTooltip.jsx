const ChartTooltip = ({ active, payload, label, labelFormatter, valueFormatter }) => {
  if (!active || !payload || !payload.length) return null;

  const heading = labelFormatter ? labelFormatter(label, payload) : label;

  return (
    <div className="chart-tooltip">
      {heading !== undefined && heading !== null && heading !== '' && (
        <div className="tooltip-title">{heading}</div>
      )}
      {payload.map((entry, idx) => {
        const name = entry.name ?? entry.dataKey;
        const formatted = valueFormatter
          ? valueFormatter(entry.value, name, entry)
          : [typeof entry.value === 'number' ? entry.value.toLocaleString('en-IN') : entry.value, name];
        const [displayVal, displayLabel] = Array.isArray(formatted) ? formatted : [formatted, name];
        const swatchColor = entry.color || entry.stroke || entry.fill || 'var(--primary)';

        return (
          <div className="tooltip-item" key={`${name}-${idx}`}>
            <span className="tooltip-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: swatchColor,
                  flexShrink: 0,
                }}
              />
              {displayLabel}
            </span>
            <span className="tooltip-value">{displayVal}</span>
          </div>
        );
      })}
    </div>
  );
};

export default ChartTooltip;
