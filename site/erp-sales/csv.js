// قراءة ملفات CSV (يُصدَّر من Excel عبر: حفظ باسم ← CSV) وبناء قوالب للتنزيل.
import { normDigits } from './lib.js';

// يفك الترميز: UTF-8 أولاً، وإن فشل فـ windows-1256 (الافتراضي لـ Excel العربي على ويندوز)
export function decodeBytes(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1256').decode(buffer);
  }
}

// يحلّل النص إلى مصفوفة صفوف. يدعم علامات الاقتباس والفاصلة والفاصلة المنقوطة والتبويب.
export function parseCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiter = [',', ';', '\t']
    .map((d) => [d, firstLine.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0];

  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }

  return rows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c !== ''));
}

// يحوّل الصفوف إلى كائنات حسب أسماء الأعمدة المقبولة.
// columns: { key: { aliases: [...], required?: true } }
export function toObjects(rows, columns) {
  if (rows.length < 2) throw new Error('الملف فارغ أو فيه صف العناوين فقط');
  const header = rows[0].map((c) => c.toLowerCase().replace(/\s+/g, ' ').trim());

  const index = {};
  for (const [key, def] of Object.entries(columns)) {
    const i = header.findIndex((h) => def.aliases.some((a) => a.toLowerCase() === h));
    if (i === -1 && def.required) {
      throw new Error(`لم أجد عمود «${def.aliases[0]}» في الملف. الأعمدة الموجودة: ${rows[0].join('، ')}`);
    }
    index[key] = i;
  }
  return rows.slice(1).map((r) => {
    const o = {};
    for (const key of Object.keys(columns)) o[key] = index[key] >= 0 ? (r[index[key]] ?? '') : '';
    return o;
  });
}

export const numberOrNull = (s) => {
  const t = normDigits(s);
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

// تنزيل ملف CSV (مع BOM حتى يفتحه Excel بالعربي صح)
export function downloadCsv(filename, rows) {
  // حماية من حقن المعادلات: Excel ينفّذ أي خلية تبدأ بـ = + - @ كمعادلة، فنسبقها بفاصلة علوية (الأرقام السالبة الصريحة تُترك)
  const safe = (c) => (/^[=+\-@\t\r]/.test(c) && !/^-?\d+(\.\d+)?$/.test(c) ? `'${c}` : c);
  const esc = (c0) => { const c = safe(c0); return /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c; };
  const body = rows.map((r) => r.map((c) => esc(String(c ?? ''))).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function readCsvFile(file) {
  if (file.size > 4_000_000) throw new Error('الملف كبير جداً (الحد 4 ميغابايت)');
  return parseCsv(decodeBytes(await file.arrayBuffer()));
}
