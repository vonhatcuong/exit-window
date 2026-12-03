import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawChart } from '../public/chart.js';

test('plots both capacity scenarios on one scale and breaks lines at missing values', () => {
  const paths = [];
  const context = {
    scale() {},
    fillText() {},
    beginPath() { this.path = []; },
    moveTo(x, y) { this.path.push(['move', x, y]); },
    lineTo(x, y) { this.path.push(['line', x, y]); },
    stroke() { paths.push({ color: this.strokeStyle, points: this.path, dash: this.dash }); },
    setLineDash(dash) { this.dash = dash; },
  };
  const canvas = {
    getBoundingClientRect: () => ({ width: 600, height: 300 }),
    getContext: () => context,
  };
  const series = values => values.map((value, index) => ({ value, end: 1700000000 + index * 3600 }));
  drawChart(canvas, { baseline: series([6, 8, 7, 6]), outage: series([3, null, 0, 1]) }, 4);
  const baseline = paths.find(path => path.color === '#75dfb3');
  const outage = paths.find(path => path.color === '#f4bc88');
  const position = paths.find(path => path.dash?.length);
  assert.deepEqual(baseline.points.map(([command]) => command), ['move', 'line', 'line', 'line']);
  assert.deepEqual(outage.points.map(([command]) => command), ['move', 'move', 'line']);
  assert.equal(outage.points[1][2], 274);
  assert.ok(baseline.points[0][2] < position.points[0][2]);
  assert.ok(outage.points[0][2] > position.points[0][2]);
});
