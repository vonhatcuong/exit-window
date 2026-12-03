const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });

function axisCeiling(value) {
  const scale = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  const factor = [1, 2, 2.5, 5, 10].find(step => step * scale >= value);
  return (factor ?? 10) * scale;
}

export function drawChart(canvas, { baseline, outage }, size, activeIndex = null) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height || !baseline.length) return null;
  const ratio = Math.min(globalThis.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  const top = 12;
  const bottom = height - 26;
  const left = width < 410 ? 42 : 51;
  const right = width - 10;
  const lines = [[baseline, '#75dfb3'], [outage, '#f4bc88']];
  const highest = Math.max(...lines.flatMap(([series]) => series.map(point => point.value ?? 0)), size ?? 0);
  const verticalMax = axisCeiling(highest * 1.06);
  const x = index => left + (right - left) * index / Math.max(1, baseline.length - 1);
  const y = value => bottom - (bottom - top) * value / verticalMax;

  context.font = '11px system-ui';
  context.textBaseline = 'middle';
  context.fillStyle = '#a0a4ba';
  context.strokeStyle = '#303244';
  context.textAlign = 'right';
  for (let i = 0; i <= 3; i++) {
    const value = verticalMax * i / 3;
    const vertical = y(value);
    context.beginPath();
    context.moveTo(left, vertical);
    context.lineTo(right, vertical);
    context.stroke();
    context.fillText(money.format(value), left - 7, vertical);
  }
  context.textAlign = 'center';
  const tickCount = width < 430 ? 4 : 6;
  for (let i = 0; i < tickCount; i++) {
    const index = Math.round(i * (baseline.length - 1) / (tickCount - 1));
    context.beginPath();
    context.moveTo(x(index), top);
    context.lineTo(x(index), bottom);
    context.stroke();
    context.textAlign = i === 0 ? 'left' : i === tickCount - 1 ? 'right' : 'center';
    context.fillText(shortDate.format(baseline[index].end * 1000), x(index), bottom + 16);
  }

  context.lineWidth = 1.45;
  context.lineJoin = 'round';
  for (const [series, color] of lines) {
    context.strokeStyle = color;
    context.beginPath();
    let connected = false;
    series.forEach(({ value }, index) => {
      if (value === null) {
        connected = false;
        return;
      }
      if (connected) context.lineTo(x(index), y(value));
      else context.moveTo(x(index), y(value));
      connected = true;
    });
    context.stroke();
  }

  if (size !== null) {
    context.strokeStyle = '#bfc1d1';
    context.setLineDash([5, 4]);
    context.beginPath();
    context.moveTo(left, y(size));
    context.lineTo(right, y(size));
    context.stroke();
    context.setLineDash([]);
  }

  if (activeIndex !== null && baseline[activeIndex]) {
    const px = x(activeIndex);
    context.strokeStyle = '#8983a5';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(px, top);
    context.lineTo(px, bottom);
    context.stroke();
    for (const [series, color] of lines) {
      const value = series[activeIndex]?.value;
      if (value == null) continue;
      context.beginPath();
      context.arc(px, y(value), 4, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
    }
  }
  return { left, right, width };
}
