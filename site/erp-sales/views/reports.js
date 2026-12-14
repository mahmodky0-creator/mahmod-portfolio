// التقارير: مبيعات، تحصيل، ديون العملاء (قراءة فقط)
import { h, api, field, run, state, card, table, money, fmtQty } from '../lib.js';

const today = () => new Date().toLocaleDateString('en-CA'); // تاريخ جهاز المستخدم المحلي وليس UTC
const range = { from: `${today().slice(0, 8)}01`, to: today() };
const METHOD = { cash: 'نقداً', transfer: 'حوالة', cheque: 'شيك', journal: 'سند قيد (بلا نقد)' };

export async function viewReports(main, { me }) {
  const q = `from=${range.from}&to=${range.to}`;
  const [sales, col, debts] = await Promise.all([
    api('GET', `/api/reports/sales?${q}`), api('GET', `/api/reports/collections?${q}`), api('GET', '/api/reports/debts'),
  ]);

  const from = h('input', { type: 'date', value: range.from });
  const to = h('input', { type: 'date', value: range.to });
  main.append(card('المدة',
    h('form', { class: 'row', 'data-nodraft': true, onsubmit: (e) => { e.preventDefault(); range.from = from.value; range.to = to.value; state.refresh(); } },
      field('من', from), field('إلى (شامل)', to), h('button', { class: 'primary', type: 'submit' }, 'عرض'))));

  main.append(card('ملخص المبيعات',
    table(['العملة', 'الفواتير', 'الإجمالي', 'الخصومات', 'المرتجعات', 'الصافي'], sales.totals.map((t) => h('tr', {},
      h('td', {}, t.currency === 'USD' ? 'دولار' : 'ليرة'), h('td', {}, t.invoices), h('td', {}, money(t.gross, t.currency)),
      h('td', {}, money(t.discounts, t.currency)), h('td', {}, money(t.returns, t.currency)), h('td', {}, h('strong', {}, money(t.net, t.currency))))),
    { empty: 'لا مبيعات بهذه المدة' })));

  main.append(card('المبيعات حسب المندوب',
    table(['المندوب', 'العملة', 'الفواتير', 'الصافي'], sales.by_rep.map((r) => h('tr', {},
      h('td', {}, r.full_name || '—'), h('td', {}, r.currency), h('td', {}, r.invoices), h('td', {}, money(r.net, r.currency)))), { empty: 'لا بيانات' })));

  main.append(card('المبيعات حسب المادة',
    table(['المادة', 'الكمية (وحدة أساسية)', 'العملة', 'الصافي'], sales.by_product.map((r) => h('tr', {},
      h('td', {}, r.name), h('td', {}, `${fmtQty(r.qty_base)} ${r.base_unit}`), h('td', {}, r.currency), h('td', {}, money(r.net, r.currency)))), { empty: 'لا بيانات' })));

  main.append(card('التحصيل',
    table(['العملة', 'الطريقة', 'عدد الدفعات', 'المبلغ'], col.totals.map((t) => h('tr', {},
      h('td', {}, t.currency), h('td', {}, METHOD[t.method]), h('td', {}, t.payments), h('td', {}, money(t.amount, t.currency)))), { empty: 'لا دفعات' }),
    h('h3', {}, 'حسب القابض'),
    table(['القابض', 'العملة', 'الدفعات', 'المبلغ'], col.by_user.map((t) => h('tr', {},
      h('td', {}, t.full_name || '—'), h('td', {}, t.currency), h('td', {}, t.payments), h('td', {}, money(t.amount, t.currency)))), { empty: 'لا بيانات' })));

  main.append(card('ديون العملاء (حتى اليوم)',
    debts.rate ? null : h('p', { class: 'flash err' }, 'لا يوجد سعر صرف لليوم، فلا يُحسب الصافي بالدولار.'),
    table(['العميل', 'المندوب', 'بالدولار', 'بالليرة', 'الصافي $', 'السقف', 'أقدم دين', ''], debts.debts.map((d) => h('tr', { class: d.over_limit ? 'sel' : '' },
      h('td', {}, d.shop_name), h('td', {}, d.rep_name || '—'), h('td', {}, money(d.usd, 'USD')), h('td', {}, money(d.syp, 'SYP')),
      h('td', {}, d.net_usd == null ? '—' : money(d.net_usd, 'USD')), h('td', {}, money(d.credit_limit_usd, 'USD')),
      h('td', {}, d.oldest_days == null ? '—' : `${d.oldest_days} يوم`),
      h('td', {}, d.over_limit && h('span', { class: 'badge off' }, 'فوق السقف')))), { empty: 'لا ديون' })));
}
