// رسوم بيانية خفيفة بـ SVG بدون مكتبات خارجية (سياسة الأمان تمنع تحميل سكربتات من خارج الموقع).
// الألوان والحركات من style.css (الأصناف chart-*) وليس من خصائص inline.
import { h } from './lib.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, String(v));
  for (const kid of kids.flat()) if (kid) el.append(kid);
  return el;
}
const nf = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
export const usd = (n) => `$${nf(n)}`;
const shortDate = (d) => d.slice(5).replace('-', '/');

// منحنى (أو عدة منحنيات) عبر الزمن. series: [{ name, cls, points: [{date, value}] }]
export function lineChart(series, { height = 190, area = true, fmt = usd } = {}) {
  const W = 640; const H = height; const padL = 8; const padR = 8; const padT = 14; const padB = 24;
  const all = series.flatMap((x) => x.points.map((p) => p.value));
  const max = Math.max(1, ...all);
  const n = Math.max(1, (series[0]?.points.length || 1) - 1);
  const X = (i) => padL + (i * (W - padL - padR)) / n;
  const Y = (v) => padT + (1 - v / max) * (H - padT - padB);
  const g = s('g');
  for (let k = 0; k <= 3; k++) { // خطوط شبكة
    const y = padT + (k * (H - padT - padB)) / 3;
    g.append(s('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'chart-grid' }));
    g.append(s('text', { x: W - padR, y: y - 3, class: 'chart-axis', 'text-anchor': 'end' }, fmt(max * (1 - k / 3))));
  }
  series.forEach((ser, si) => {
    const pts = ser.points.map((p, i) => [X(i), Y(p.value)]);
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    if (area && si === 0 && pts.length) g.append(s('path', { d: `${d} L${pts.at(-1)[0].toFixed(1)},${H - padB} L${pts[0][0].toFixed(1)},${H - padB} Z`, class: `chart-area ${ser.cls}` }));
    g.append(s('path', { d, class: `chart-line ${ser.cls}`, pathLength: 1 }));
    ser.points.forEach((p, i) => g.append(s('circle', { cx: X(i).toFixed(1), cy: Y(p.value).toFixed(1), r: 3, class: `chart-dot ${ser.cls}` }, s('title', {}, `${ser.name} ${shortDate(p.date)}: ${fmt(p.value)}`))));
  });
  const first = series[0]?.points[0]?.date; const last = series[0]?.points.at(-1)?.date;
  if (first) g.append(s('text', { x: padL, y: H - 6, class: 'chart-axis' }, shortDate(first)));
  if (last) g.append(s('text', { x: W - padR, y: H - 6, class: 'chart-axis', 'text-anchor': 'end' }, shortDate(last)));
  return h('div', { class: 'chart-wrap' },
    s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img' }, g),
    series.length > 1 && h('div', { class: 'chart-legend' }, series.map((x) => h('span', { class: `lg ${x.cls}` }, x.name))));
}

// أعمدة بتواريخ (للتوقعات). points: [{date, value}]
export function barChart(points, { height = 170, cls = 'c-brand', fmt = usd } = {}) {
  const W = 640; const H = height; const pad = 24;
  const max = Math.max(1, ...points.map((p) => p.value));
  const bw = (W - 16) / points.length;
  const g = s('g');
  points.forEach((p, i) => {
    const bh = (p.value / max) * (H - pad - 22);
    g.append(s('rect', { x: 8 + i * bw + bw * 0.18, y: H - pad - bh, width: bw * 0.64, height: Math.max(bh, 1), rx: 5, class: `chart-bar ${cls}`, 'data-i': i }, s('title', {}, `${shortDate(p.date)}: ${fmt(p.value)}`)));
    g.append(s('text', { x: 8 + i * bw + bw / 2, y: H - 7, class: 'chart-axis', 'text-anchor': 'middle' }, shortDate(p.date)));
    g.append(s('text', { x: 8 + i * bw + bw / 2, y: H - pad - bh - 5, class: 'chart-axis', 'text-anchor': 'middle' }, fmt(p.value)));
  });
  return h('div', { class: 'chart-wrap' }, s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img' }, g));
}

// قائمة أشرطة أفقية مرتبة (أفضل العملاء/المواد). items: [{name, value}]
export function hbars(items, { fmt = usd, cls = 'c-brand' } = {}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return h('p', { class: 'muted' }, 'لا توجد بيانات بعد');
  return h('div', { class: 'hbars' }, items.map((it, i) => {
    const bar = h('i', { class: `hb-fill ${cls}` });
    bar.style.setProperty('--w', `${Math.max(3, (it.value / max) * 100)}%`);
    bar.style.setProperty('--i', String(i));
    return h('div', { class: 'hb-row' }, h('span', { class: 'hb-name' }, it.name), h('div', { class: 'hb-track' }, bar), h('b', { class: 'hb-val' }, fmt(it.value)));
  }));
}

// حلقة (donut) لتوزيع الأعمار. items: [{name, value}]
export function donut(items, { fmt = usd } = {}) {
  const total = items.reduce((n, i) => n + i.value, 0);
  const R = 52; const C = 2 * Math.PI * R;
  const g = s('g', { transform: 'rotate(-90 70 70)' });
  g.append(s('circle', { cx: 70, cy: 70, r: R, class: 'donut-bg' }));
  let acc = 0;
  items.forEach((it, i) => {
    if (!total || !it.value) return;
    const len = (it.value / total) * C;
    g.append(s('circle', { cx: 70, cy: 70, r: R, class: `donut-seg seg${i}`, 'stroke-dasharray': `${len.toFixed(2)} ${(C - len).toFixed(2)}`, 'stroke-dashoffset': (-acc).toFixed(2) }, s('title', {}, `${it.name}: ${fmt(it.value)}`)));
    acc += len;
  });
  return h('div', { class: 'donut-box' },
    s('svg', { viewBox: '0 0 140 140', class: 'donut-svg', role: 'img' }, g, s('text', { x: 70, y: 66, class: 'donut-total', 'text-anchor': 'middle' }, usd(total)), s('text', { x: 70, y: 84, class: 'chart-axis', 'text-anchor': 'middle' }, 'إجمالي الذمم')),
    h('ul', { class: 'donut-legend' }, items.map((it, i) => h('li', {}, h('i', { class: `dot seg${i}` }), ` ${it.name} يوماً: `, h('b', {}, fmt(it.value))))));
}
