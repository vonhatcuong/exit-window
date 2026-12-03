const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });

function axisCeiling(value) {
  const scale = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  const factor = [1, 2, 2.5, 5, 10].find(step => step * scale >= value);
  return (factor ?? 10) * scale;
}

export function drawChart(canvas, series, size, activeIndex = null) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height || !series.length) return null;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  const top = 12;
  const bottom = height - 26;
  const left = width < 410 ? 42 : 51;
  const right = width - 10;
  const highest = Math.max(...series.map(point => point.value ?? 0), size ?? 0);
  const verticalMax = axisCeiling(highest * 1.06);
  const x = index => left + (right - left) * index / Math.max(1, series.length - 1);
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
    const index = Math.round(i * (series.length - 1) / (tickCount - 1));
    context.textAlign = i === 0 ? 'left' : i === tickCount - 1 ? 'right' : 'center';
    context.fillText(shortDate.format(series[index].end * 1000), x(index), bottom + 16);
  }

  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, '#a58aff68');
  gradient.addColorStop(1, '#a58aff06');
  const segments = [];
  let segment = [];
  series.forEach((point, index) => {
    if (point.value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push([x(index), y(point.value)]);
    }
  });
  if (segment.length) segments.push(segment);
  context.strokeStyle = '#b29bff';
  context.lineWidth = 1.45;
  context.lineJoin = 'round';
  for (const points of segments) {
    context.beginPath();
    points.forEach(([px, py], index) => index ? context.lineTo(px, py) : context.moveTo(px, py));
    context.stroke();
    context.lineTo(points.at(-1)[0], bottom);
    context.lineTo(points[0][0], bottom);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
  }

  if (size !== null) {
    context.strokeStyle = '#f4bc88';
    context.setLineDash([5, 4]);
    context.beginPath();
    context.moveTo(left, y(size));
    context.lineTo(right, y(size));
    context.stroke();
    context.setLineDash([]);
  }

  if (activeIndex !== null && series[activeIndex]) {
    const point = series[activeIndex];
    const px = x(activeIndex);
    context.strokeStyle = '#8983a5';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(px, top);
    context.lineTo(px, bottom);
    context.stroke();
    if (point.value !== null) {
      context.beginPath();
      context.arc(px, y(point.value), 4, 0, Math.PI * 2);
      context.fillStyle = '#dacdff';
      context.fill();
    }
  }
  return { left, right, width };
}
