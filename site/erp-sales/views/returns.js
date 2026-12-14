// المرتجعات: المندوب يرفع طلباً على فاتورة، والمدير يوافق (يعود المخزون وينقص الدين) أو يرفض
import { h, api, cachedGet, field, flash, run, state, card, table, money, fmtTime, fmtQty, itemsEditor } from '../lib.js';

const MANAGERS = ['admin', 'branch_manager'];
const STATUS = { pending: 'بانتظار الموافقة', approved: 'معتمد', rejected: 'مرفوض' };
const COND = { good: 'سليمة', damaged: 'تالفة' };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`);

export async function viewReturns(main, { me }) {
  const manager = MANAGERS.includes(me.role);
  const [list, invs, prods] = await Promise.all([
    api('GET', '/api/returns'),
    api('GET', '/api/invoices?status=issued'),
    cachedGet('/api/products'),
  ]);

  // طلبات بانتظار القرار (للمدير)
  const pending = list.returns.filter((r) => r.status === 'pending');
  if (manager && pending.length) {
    const details = await Promise.all(pending.map((r) => api('GET', `/api/returns/${r.id}`)));
    for (const { return: r } of details) {
      main.append(card(`طلب مرتجع #${r.id} — ${r.shop_name} — فاتورة ${r.invoice_no}`,
        h('p', { class: 'muted' }, `${r.user_name || ''} — ${fmtTime(r.created_at)} — السبب: ${r.reason}`),
        table(['المادة', 'الوحدة', 'الكمية', 'الحالة', 'القيمة'], r.items.map((it) => h('tr', {},
          h('td', {}, it.product_name), h('td', {}, it.unit_name), h('td', {}, fmtQty(it.qty)),
          h('td', {}, COND[it.condition]), h('td', {}, money(it.line_total, r.currency))))),
        h('p', {}, h('strong', {}, `المجموع: ${money(r.total, r.currency)} (ينقص من دين العميل)`)),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => run(() => api('POST', `/api/returns/${r.id}/approve`), { okMessage: 'اعتُمد المرتجع' }) }, 'موافقة'),
          h('button', { class: 'danger', onclick: () => {
            const reason = prompt('سبب الرفض:');
            if (reason) run(() => api('POST', `/api/returns/${r.id}/reject`, { reason }), { okMessage: 'رُفض المرتجع' });
          } }, 'رفض'))));
    }
  }

  if (['admin', 'branch_manager', 'rep'].includes(me.role)) {
    const inv = h('select', { required: true }, h('option', { value: '' }, '— اختر الفاتورة —'),
      invs.invoices.map((i) => h('option', { value: i.id }, `${i.invoice_no} — ${i.shop_name} — ${money(i.total, i.currency)}`)));
    const reason = h('input', { type: 'text', required: true, maxlength: 300, placeholder: 'مثلاً: منتهية الصلاحية' });
    const cond = h('select', {}, h('option', { value: 'good' }, 'سليمة (تعود للمخزون)'), h('option', { value: 'damaged' }, 'تالفة (لا تعود للمخزون)'));
    const editor = itemsEditor(prods.products);
    main.append(card('مرتجع جديد',
      h('p', { class: 'muted' }, manager ? 'مرتجع المدير يُعتمد فوراً.' : 'طلبك يذهب للمدير، وبعد موافقته يعود المخزون وتنقص قيمته من دين العميل.'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          let items;
          try { items = editor.getItems(); } catch (err) { return flash(err.message); }
          run(() => api('POST', '/api/returns', { client_uuid: uuid(), invoice_id: Number(inv.value), reason: reason.value, condition: cond.value, items }),
            { okMessage: (r) => (r.return.status === 'approved' ? 'اعتُمد المرتجع' : 'أُرسل طلب المرتجع للمدير') });
        },
      },
      h('div', { class: 'grid-form' }, field('الفاتورة', inv), field('السبب', reason), field('حالة البضاعة', cond)),
      h('h3', {}, 'المواد المرتجعة'), editor.node,
      h('button', { class: 'primary', type: 'submit' }, manager ? 'تسجيل المرتجع' : 'إرسال الطلب'))));
  }

  main.append(card('المرتجعات',
    table(['#', 'الوقت', 'العميل', 'الفاتورة', 'القيمة', 'الحالة'], list.returns.map((r) => h('tr', {},
      h('td', {}, r.id), h('td', {}, fmtTime(r.created_at)), h('td', {}, r.shop_name), h('td', {}, r.invoice_no),
      h('td', {}, money(r.total, r.currency)),
      h('td', {}, h('span', { class: r.status === 'approved' ? 'badge ok' : r.status === 'rejected' ? 'badge off' : 'badge' }, STATUS[r.status])))),
    { empty: 'لا توجد مرتجعات' })));
}
