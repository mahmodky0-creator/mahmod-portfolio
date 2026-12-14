// لوحة الإدارة: ما حدث / ما يحدث الآن / ما سيحدث، مع رسوم بيانية
import { h, api, card, table, fmtQty } from '../lib.js';
import { lineChart, barChart, hbars, donut, usd } from '../charts.js';

export const DASH_SECTIONS = [['happened', 'ما حدث'], ['now', 'ما يحدث الآن'], ['will', 'ما سيحدث']];

const kpi = (label, value, cls = '') => h('div', { class: `kpi ${cls}` }, h('span', { class: 'kpi-l' }, label), h('b', { class: 'kpi-v' }, value));

export async function viewDashboard(main, ctx = {}) {
  const section = ctx.section || 'happened';
  const d = await api('GET', '/api/dashboard');

  main.append(h('div', { class: 'seg-tabs' }, DASH_SECTIONS.map(([k, label]) =>
    h('button', { class: k === section ? 'seg-tab active' : 'seg-tab', onclick: () => ctx.goSection?.(k) }, label))));

  if (!d.rate) main.append(h('p', { class: 'flash warn' }, 'لا يوجد سعر صرف معتمد لليوم، فالأرقام بالليرة قد لا تكون دقيقة بالدولار.'));
  main.append(h('p', { class: 'muted' }, `كل المبالغ بالدولار تقريباً (الليرة ÷ سعر الصرف المسجّل وقت العملية). تاريخ اليوم: ${d.today}`));

  if (section === 'happened') {
    const t = d.happened.totals;
    main.append(h('div', { class: 'kpis' },
      kpi('مبيعات آخر 30 يوماً', usd(t.sales), 'k-brand'), kpi('المقبوض (غير سندات القيد)', usd(t.collections), 'k-teal'),
      kpi('المشتريات', usd(t.purchases), 'k-amber'), kpi('عدد الفواتير', fmtQty(t.invoices))));
    main.append(card('المبيعات والتحصيل والمشتريات يومياً',
      lineChart([
        { name: 'المبيعات', cls: 'c-brand', points: d.happened.sales },
        { name: 'المقبوض', cls: 'c-teal', points: d.happened.collections },
        { name: 'المشتريات', cls: 'c-amber', points: d.happened.purchases },
      ])));
    main.append(h('div', { class: 'two-col' },
      card('أفضل العملاء (30 يوماً)', hbars(d.happened.top_customers)),
      card('أكثر المواد مبيعاً (بالوحدة الأساسية)', hbars(d.happened.top_products, { fmt: (n) => fmtQty(n), cls: 'c-teal' }))));
    main.append(card('عدد الفواتير يومياً', barChart(d.happened.invoices.slice(-14), { cls: 'c-teal', fmt: (n) => fmtQty(n) })));
  }

  if (section === 'now') {
    const n = d.now;
    main.append(h('div', { class: 'kpis' },
      kpi('فواتير اليوم', fmtQty(n.invoices_today), 'k-brand'),
      kpi('ذمم العملاء (لنا)', usd(n.receivable), 'k-teal'),
      kpi('ديون الموردين (علينا)', usd(n.payable), 'k-amber'),
      kpi('نقد بذمة المندوبين', usd(n.rep_cash)),
      kpi('جلسات تحميل مفتوحة', fmtQty(n.open_sessions)),
      kpi('فواتير تحتاج مراجعة', fmtQty(n.needs_review), n.needs_review ? 'k-red' : '')));
    main.append(h('div', { class: 'two-col' },
      card('أعمار ديون العملاء', donut(n.aging)),
      card('الصافي التقريبي', h('div', { class: 'net' },
        h('p', {}, 'لنا عند العملاء: ', h('b', { class: 'pos' }, usd(n.receivable))),
        h('p', {}, 'علينا للموردين: ', h('b', { class: 'neg' }, usd(n.payable))),
        h('p', { class: 'net-total' }, 'الفرق: ', h('b', { class: n.receivable - n.payable >= 0 ? 'pos' : 'neg' }, usd(n.receivable - n.payable))),
        h('p', { class: 'muted' }, 'لا يشمل النقد بالصندوق ولا قيمة المخزون.')))));
  }

  if (section === 'will') {
    const w = d.will;
    main.append(h('div', { class: 'kpis' }, kpi('مبيعات متوقعة (7 أيام)', usd(w.forecast_total), 'k-brand'), kpi('مواد قد تنفد خلال 14 يوماً', fmtQty(w.running_out.length), w.running_out.length ? 'k-red' : '')));
    main.append(card('توقع المبيعات للأيام السبعة القادمة', barChart(w.sales_forecast, { cls: 'c-brand' }),
      h('p', { class: 'muted' }, 'تقدير بسيط: متوسط نفس اليوم من الأسبوع خلال آخر 4 أسابيع. ليس وعداً، ويتأثر بالأعياد وتغيّر الأسعار.')));
    main.append(card('مواد ستنفد قريباً (حسب معدل البيع الحالي)',
      table(['المادة', 'المتوفر بمستودع الفرع', 'تكفي لحوالي'], w.running_out.map((r) => h('tr', {},
        h('td', {}, r.name), h('td', {}, `${fmtQty(r.qty)} ${r.unit}`), h('td', { class: r.days <= 3 ? 'neg' : '' }, `${fmtQty(r.days)} يوم`))),
      { empty: 'لا توجد مواد مهددة بالنفاد خلال 14 يوماً. ممتاز.' }),
      h('p', { class: 'muted' }, w.expected_collection_note)));
  }
}
