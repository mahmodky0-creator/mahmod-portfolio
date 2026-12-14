// الشريط العلوي بقوائم منسدلة زجاجية (الرئيسية، لوحة الإدارة، النسخ الاحتياطي، حسابي)
// + شريط المستخدم العائم أسفل اليمين. الألوان والحركات كلها من style.css.
import { h, api, ROLE_LABELS } from './lib.js';

const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  branch: 'M4 21V7l8-4 8 4v14M9 21v-5h6v5M9 10h.01M15 10h.01M9 13h.01M15 13h.01',
  users: 'M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7M21 20v-2a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8',
  box: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  tag: 'M20 13l-7 7-9-9V4h7l9 9zM8.5 8.5h.01',
  doc: 'M7 3h8l5 5v13H7zM14 3v6h6M10 13h7M10 17h7',
  ret: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-2',
  wallet: 'M3 7h16a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 7l12-3v3M16 14h.01',
  cart: 'M3 4h2l2.4 11h10l2-8H7M9 20h.01M17 20h.01',
  chart: 'M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-9',
  rate: 'M7 7h11l-3-3M17 17H6l3 3M4 12h16',
  truck: 'M2 6h11v10H2zM13 9h5l3 3v4h-8M6 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3M17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3',
  scale: 'M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 006 0L5 7zM19 7l-3 7a3.5 3.5 0 006 0l-3-7z',
  log: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8M4 21a8 8 0 0116 0',
  key: 'M14 10a4 4 0 11-3.5 6L3 16v3h3v-2h2v-2h2.5M16 8h.01',
  dash: 'M4 13h6V4H4zM14 20h6V11h-6zM14 8h6V4h-6zM4 20h6v-4H4z',
  clock: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18',
  spark: 'M4 17l5-6 4 3 7-9M16 5h4v4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  down: 'M12 4v11M7 10l5 5 5-5M5 20h14',
};
export function icon(name, cls = 'ic') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name] || ICONS.dot || ICONS.home);
  svg.append(path);
  return svg;
}

// مجموعات قائمة «الرئيسية»: [العنوان، [[مفتاح التبويب، أيقونة]...]]
export const HOME_GROUPS = [
  ['المبيعات', [['invoices', 'doc'], ['returns', 'ret'], ['accounts', 'wallet'], ['ledger', 'scale']]],
  ['المشتريات', [['purchases', 'cart']]],
  ['المخزون', [['stock', 'box'], ['loading', 'truck'], ['variances', 'scale']]],
  ['البيانات', [['customers', 'users'], ['products', 'box'], ['prices', 'tag'], ['org', 'branch'], ['branches', 'branch'], ['users', 'user']]],
  ['المالية', [['reports', 'chart'], ['rates', 'rate']]],
  ['الإدارة', [['audit', 'log']]],
];

let openKey = null;
const closers = [];
function closeAll() { for (const c of closers) c(); openKey = null; }
document.addEventListener('click', (e) => { if (!e.target.closest?.('.dd')) closeAll(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

// يحدد من أي حافة تنفتح اللوحة: الزر بالنصف الأيسر من الشاشة ← تحاذي حافته اليسرى وتمتد يميناً (وإلا تحاذي اليمنى وتمتد يساراً).
// هذا يمنع خروج اللوحة من الشاشة من أساسه، دون الاعتماد على الإزاحة اللاحقة.
export function alignPanel(btn, panel) {
  const vw = document.documentElement?.clientWidth || globalThis.innerWidth || 0;
  const r = btn.getBoundingClientRect();
  if (!vw || !r.width) return;
  panel.classList.toggle('end', r.left + r.width / 2 < vw / 2);
}

// يبقي اللوحة داخل حدود الشاشة (القائمة الأقرب للحافة كانت تخرج خارجها وتسبب تمريراً أفقياً)
export function clampPanel(panel, margin = 8) {
  const r = panel.getBoundingClientRect();
  const vw = document.documentElement?.clientWidth || globalThis.innerWidth || 0;
  if (!vw || !r.width) return;
  let dx = 0;
  if (r.left < margin) dx = margin - r.left;
  else if (r.right > vw - margin) dx = vw - margin - r.right;
  panel.style.setProperty('translate', dx ? `${Math.round(dx)}px 0` : 'none');
}

// قائمة منسدلة عامة. build(panel) يملأ اللوحة عند كل فتح (قد يكون async).
export function dropdown({ key, label, ic, build, wide = false, current = false }) {
  const panel = h('div', { class: wide ? 'dd-panel wide' : 'dd-panel', role: 'menu' });
  const btn = h('button', { class: current ? 'dd-btn current' : 'dd-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', type: 'button' }, icon(ic), h('span', {}, label), icon('down', 'ic chev'));
  const root = h('div', { class: 'dd' }, btn, panel);
  const close = () => { root.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
  closers.push(close);
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const was = root.classList.contains('open');
    closeAll();
    if (was) return;
    openKey = key;
    panel.replaceChildren();
    root.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    alignPanel(btn, panel);
    await build(panel, close);
    clampPanel(panel);
    globalThis.requestAnimationFrame?.(() => clampPanel(panel));
  });
  return root;
}

// عناصر قائمة بسيطة (مع حركة دخول متتالية)
export function menuItem({ label, ic, active = false, onclick, note }, i = 0) {
  const b = h('button', { class: active ? 'dd-item active' : 'dd-item', role: 'menuitem', type: 'button', onclick }, h('span', { class: 'bub' }, icon(ic)), h('span', { class: 'lbl' }, label), note && h('small', {}, note));
  b.style.setProperty('--i', String(i));
  return b;
}

export const initial = (name) => (name || '?').trim().charAt(0);

// شريط المستخدم العائم أسفل اليمين (آخر شيء بالصفحة)
export function userDock(me, onLogout) {
  return h('div', { class: 'user-dock no-print' },
    h('span', { class: 'avatar' }, initial(me.full_name)),
    h('div', { class: 'ud-text' }, h('b', {}, me.full_name), h('small', {}, [ROLE_LABELS[me.role], me.branch_name ? ` — ${me.branch_name}` : ''])),
    h('button', { class: 'ud-out', type: 'button', onclick: onLogout }, icon('out'), h('span', {}, 'خروج')));
}

export const fmtBytes = (n) => (n == null ? '—' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export { api };
