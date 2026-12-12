export function compactNumber(value) {
  const abs = Math.abs(value), sign = value < 0 ? '-' : '';
  if (abs < 1000) return sign + (Number.isInteger(abs) ? String(abs) : String(Number(abs.toPrecision(3))));
  let [div, unit] = abs >= 1e7 ? [1e7, ' Cr'] : abs >= 1e5 ? [1e5, 'L'] : [1e3, 'K'];
  let scaled = Number((abs / div).toPrecision(3));
  if (scaled >= 100 && unit === 'K') [scaled, unit] = [1, 'L'];
  else if (scaled >= 100 && unit === 'L') [scaled, unit] = [1, ' Cr'];
  return `${sign}${scaled.toLocaleString('en-IN', { maximumFractionDigits: 2 })}${unit}`;
}
