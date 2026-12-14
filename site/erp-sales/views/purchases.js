// المشتريات: فواتير الشراء (تُدخل المخزون)، الموردون وكشوف حساباتهم ودفعاتهم، وتقرير المشتريات
import { h, api, field, flash, run, state, card, table, toMinor, money, fmtTime, fmtQty, num, unitLabel, statusBadge } from '../lib.js';
import { hbars } from '../charts.js';

const MANAGERS = ['admin', 'branch_manager'];
const METHOD = { cash: 'نقداً', transfer: 'حوالة', cheque: 'شيك' };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`);
const select = (options, value) => h('select', {}, options.map(([v, label]) => h('option', { value: v, selected: String(v) === String(value) }, label)));

let sub = 'invoices'; // invoices | suppliers | report
let openPurchase = null;
let openSupplier = null;

export const goPurchases = (s) => { sub = s; openPurchase = null; openSupplier = null; state.refresh(); };

export async function viewPurchases(main, { me }) {
  main.append(h('div', { class: 'seg-tabs' }, [['invoices', 'فواتير الشراء'], ['suppliers', 'الموردون'], ['report', 'تقرير المشتريات']].map(([k, label]) =>
    h('button', { class: k === sub ? 'seg-tab active' : 'seg-tab', onclick: () => goPurchases(k) }, label))));
  if (sub === 'suppliers') return suppliersView(main, me);
  if (sub === 'report') return reportView(main);
  return invoicesView(main, me);
}

// ---------- فواتير الشراء ----------
async function invoicesView(main, me) {
  const [{ suppliers }, { products }, { purchases }, { costs }] = await Promise.all([
    api('GET', '/api/suppliers?active=1'), api('GET', '/api/products'), api('GET', '/api/purchases'), api('GET', '/api/purchases/last-costs/list'),
  ]);
  const activeProducts = products.filter((p) => p.is_active);
  if (!suppliers.length) {
    main.append(card('فاتورة شراء جديدة', h('p', { class: 'muted' }, 'أضف مورداً أولاً من تبويب «الموردون».'), h('button', { class: 'primary', onclick: () => goPurchases('suppliers') }, 'الذهاب للموردين')));
  } else {
    const supplier = select(suppliers.map((s) => [s.id, s.name]), suppliers[0].id);
    const currency = select([['USD', 'دولار $'], ['SYP', 'ليرة سورية']], 'USD');
    const supNo = h('input', { type: 'text', maxlength: 60, placeholder: 'اختياري' });
    const paid = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'اتركه فارغاً = آجل بالكامل' });
    const method = select(Object.entries(METHOD), 'cash');
    const notes = h('input', { type: 'text', maxlength: 500, placeholder: 'اختياري' });
    const rowsBox = h('div', { class: 'items' });
    const rows = [];
    const totalEl = h('b', {}, '0');
    let invUuid = uuid();

    const costHint = (productId, unitId) => {
      const c = costs.find((x) => x.product_id === Number(productId) && x.unit_id === Number(unitId) && x.currency === currency.value);
      return c ? `آخر شراء: ${money(c.unit_cost, c.currency)}` : '';
    };
    const recalc = () => {
      let sum = 0;
      for (const r of rows) {
        const q = num(r.qty.value); const c = toMinor(r.cost.value);
        const line = Number.isFinite(q) && Number.isFinite(c) ? Math.round(q * c) : 0;
        r.line.textContent = line ? money(line, currency.value) : '—';
        sum += line;
        r.hint.textContent = costHint(r.product.value, r.unit.value);
      }
      totalEl.textContent = money(sum, currency.value);
    };
    const addRow = () => {
      const product = h('select', {}, h('option', { value: '' }, '— المادة —'), activeProducts.map((p) => h('option', { value: p.id }, p.name)));
      const unit = h('select', {});
      const qty = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'الكمية' });
      const cost = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'سعر الوحدة' });
      const line = h('span', { class: 'muted' }, '—');
      const hint = h('small', { class: 'muted' });
      const fillUnits = () => {
        const p = activeProducts.find((x) => String(x.id) === product.value);
        unit.replaceChildren(...(p ? p.units.map((u) => h('option', { value: u.id }, unitLabel(u, p.base_unit))) : []));
        recalc();
      };
      product.addEventListener('change', fillUnits);
      for (const el of [unit, qty, cost]) el.addEventListener('input', recalc);
      const row = { product, unit, qty, cost, line, hint };
      rows.push(row);
      rowsBox.append(h('div', { class: 'item-row' }, product, unit, qty, cost, line, hint,
        h('button', { class: 'link', type: 'button', onclick: (e) => { rows.splice(rows.indexOf(row), 1); e.target.closest('.item-row').remove(); recalc(); } }, 'حذف')));
    };
    currency.addEventListener('change', recalc);
    addRow();

    main.append(card('فاتورة شراء جديدة',
      h('p', { class: 'muted' }, 'تُدخل البضاعة لمستودع فرع المورد فوراً وتُسجَّل تكلفتها، وما لم يُدفع منها يصير ديناً للمورد.'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const items = rows.map((r, i) => {
            if (!r.product.value) throw new Error(`اختر المادة بالسطر ${i + 1}`);
            const q = num(r.qty.value); const c = toMinor(r.cost.value);
            if (!Number.isFinite(q) || q <= 0) throw new Error(`كمية غير صالحة بالسطر ${i + 1}`);
            if (!Number.isFinite(c) || c < 0) throw new Error(`سعر غير صالح بالسطر ${i + 1}`);
            return { product_id: Number(r.product.value), unit_id: Number(r.unit.value), qty: q, unit_cost: c };
          });
          if (!items.length) throw new Error('أضف مادة واحدة على الأقل');
          const total = items.reduce((n, it) => n + Math.round(it.qty * it.unit_cost), 0);
          const paidMinor = paid.value.trim() ? toMinor(paid.value) : 0;
          if (!Number.isFinite(paidMinor) || paidMinor < 0 || paidMinor > total) throw new Error('المبلغ المدفوع غير صالح أو أكبر من المجموع');
          const name = supplier.selectedOptions[0].textContent;
          if (!confirm(`تأكيد فاتورة شراء من «${name}»؟\nالمجموع: ${money(total, currency.value)}\nالمدفوع الآن: ${money(paidMinor, currency.value)}\nيبقى للمورد: ${money(total - paidMinor, currency.value)}\n(تُدخل البضاعة للمخزون فوراً)`)) return;
          const body = { client_uuid: invUuid, syp_scale: 'new', supplier_id: Number(supplier.value), currency: currency.value, supplier_invoice_no: supNo.value || undefined, items, paid_amount: paidMinor || undefined, payment_method: method.value, notes: notes.value || undefined };
          run(async () => { const r = await api('POST', '/api/purchases', body); invUuid = uuid(); openPurchase = r.purchase.id; return r; },
            { okMessage: (r) => `تم تسجيل فاتورة الشراء ${r.purchase.purchase_no} وأُدخلت البضاعة للمخزون` });
        },
      },
        h('div', { class: 'grid-form' }, field('المورد', supplier), field('العملة', currency), field('رقم فاتورة المورد', supNo)),
        h('h3', {}, 'المواد'), rowsBox,
        h('button', { class: 'secondary', type: 'button', onclick: addRow }, '+ إضافة مادة'),
        h('p', {}, 'المجموع: ', totalEl),
        h('div', { class: 'grid-form' }, field('المدفوع الآن', paid), field('طريقة الدفع', method), field('ملاحظات', notes)),
        h('button', { class: 'primary', type: 'submit' }, 'تسجيل فاتورة الشراء'))));
  }

  // التفاصيل المفتوحة
  if (openPurchase) {
    const p = (await api('GET', `/api/purchases/${openPurchase}`)).purchase;
    main.append(card(`فاتورة الشراء ${p.purchase_no}`,
      h('p', {}, `المورد: ${p.supplier_name} — ${fmtTime(p.created_at)} — ${p.status === 'issued' ? 'صادرة' : 'ملغاة'}${p.supplier_invoice_no ? ` — رقم المورد: ${p.supplier_invoice_no}` : ''}`),
      table(['المادة', 'الوحدة', 'الكمية', 'سعر الوحدة', 'المجموع'], p.items.map((it) => h('tr', {},
        h('td', {}, it.product_name), h('td', {}, it.unit_name), h('td', {}, fmtQty(it.qty)), h('td', {}, money(it.unit_cost, p.currency)), h('td', {}, money(it.line_total, p.currency))))),
      h('p', {}, `المجموع ${money(p.total, p.currency)} — دُفع عند الشراء ${money(p.paid_now, p.currency)}`),
      p.notes && h('p', { class: 'muted' }, p.notes),
      p.status === 'cancelled' && h('p', { class: 'flash err' }, `ملغاة: ${p.cancel_reason}`),
      h('div', { class: 'row' },
        p.status === 'issued' && MANAGERS.includes(me.role) && h('button', { class: 'danger', onclick: () => {
          const reason = prompt('سبب إلغاء فاتورة الشراء (يُخرج البضاعة من المخزون):');
          if (reason) run(() => api('POST', `/api/purchases/${p.id}/cancel`, { reason }), { okMessage: 'أُلغيت فاتورة الشراء وأُخرجت البضاعة' });
        } }, 'إلغاء الفاتورة'),
        h('button', { class: 'secondary', onclick: () => { openPurchase = null; state.refresh(); } }, 'إغلاق'))));
  }

  main.append(card('فواتير الشراء', table(['الرقم', 'المورد', 'الوقت', 'المجموع', 'المدفوع عند الشراء', 'الحالة', ''], purchases.map((p) => h('tr', {},
    h('td', {}, p.purchase_no), h('td', {}, p.supplier_name), h('td', {}, fmtTime(p.created_at)), h('td', {}, money(p.total, p.currency)),
    h('td', {}, money(p.paid_now, p.currency)), h('td', {}, p.status === 'issued' ? 'صادرة' : 'ملغاة'),
    h('td', {}, h('button', { class: 'link', onclick: () => { openPurchase = p.id; state.refresh(); } }, 'عرض')))), { empty: 'لا توجد فواتير شراء بعد' })));
}

// ---------- الموردون ----------
async function suppliersView(main, me) {
  const { suppliers } = await api('GET', '/api/suppliers');
  const bal = (b) => ['USD', 'SYP'].filter((c) => b[c]).map((c) => h('div', { class: b[c] > 0 ? 'neg' : 'pos' }, `${b[c] > 0 ? 'علينا' : 'لنا'} ${money(Math.abs(b[c]), c)}`));

  main.append(card('الموردون', table(['المورد', ...(me.role === 'admin' ? ['الفرع'] : []), 'الهاتف', 'الرصيد', 'الحالة', ''], suppliers.map((s) => h('tr', {},
    h('td', {}, s.name), me.role === 'admin' && h('td', {}, s.branch_name), h('td', {}, s.phone || '—'),
    h('td', {}, bal(s.balance).length ? bal(s.balance) : '—'), h('td', {}, statusBadge(s.is_active)),
    h('td', {},
      h('button', { class: 'link', onclick: () => { openSupplier = s.id; state.refresh(); } }, 'كشف حساب'), ' ',
      h('button', { class: 'link', onclick: () => run(() => api('PATCH', `/api/suppliers/${s.id}`, { is_active: !s.is_active })) }, s.is_active ? 'تعطيل' : 'تفعيل')))),
  { empty: 'لا يوجد موردون بعد' })));

  if (openSupplier) await supplierStatement(main, me, openSupplier);

  const name = h('input', { required: true, maxlength: 120 });
  const phone = h('input', { maxlength: 40 });
  const notes = h('input', { maxlength: 300 });
  let branchSel = null;
  if (me.role === 'admin') {
    const { branches } = await api('GET', '/api/branches');
    branchSel = select(branches.map((b) => [b.id, b.name]), branches[0]?.id);
  }
  main.append(card('إضافة مورد', h('form', {
    class: 'grid-form',
    onsubmit: (e) => { e.preventDefault(); run(() => api('POST', '/api/suppliers', { name: name.value, phone: phone.value || undefined, notes: notes.value || undefined, ...(branchSel ? { branch_id: Number(branchSel.value) } : {}) }), { okMessage: 'أُضيف المورد' }); },
  }, field('اسم المورد', name), branchSel && field('الفرع', branchSel), field('الهاتف', phone), field('ملاحظات', notes), h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));
}

async function supplierStatement(main, me, supplierId) {
  const st = await api('GET', `/api/suppliers/${supplierId}/statement`);
  const currency = select([['USD', 'دولار $'], ['SYP', 'ليرة سورية']], 'USD');
  const amount = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: 'المبلغ' });
  const method = select(Object.entries(METHOD), 'cash');
  const note = h('input', { type: 'text', maxlength: 300, placeholder: 'اختياري' });
  let payUuid = uuid();
  const bal = ['USD', 'SYP'].map((c) => `${c === 'USD' ? 'دولار' : 'ليرة'}: ${st.balance[c] > 0 ? 'علينا' : st.balance[c] < 0 ? 'لنا' : 'مسدّد'} ${st.balance[c] ? money(Math.abs(st.balance[c]), c) : ''}`);

  main.append(card(`كشف حساب: ${st.supplier.name}`,
    h('p', {}, bal.join(' — ')),
    h('h3', {}, 'فواتير الشراء'),
    table(['الرقم', 'رقم المورد', 'الوقت', 'المجموع', 'الحالة'], st.purchases.map((p) => h('tr', {}, h('td', {}, p.purchase_no), h('td', {}, p.supplier_invoice_no || '—'), h('td', {}, fmtTime(p.created_at)), h('td', {}, money(p.total, p.currency)), h('td', {}, p.status === 'issued' ? 'صادرة' : 'ملغاة'))), { empty: 'لا توجد فواتير' }),
    h('h3', {}, 'الدفعات للمورد'),
    table(['الوقت', 'المبلغ', 'الطريقة', 'ملاحظة', 'الحالة', ''], st.payments.map((p) => h('tr', {},
      h('td', {}, fmtTime(p.created_at)), h('td', {}, money(p.amount, p.currency)), h('td', {}, METHOD[p.method]), h('td', {}, p.note || ''), h('td', {}, p.voided_at ? 'ملغاة' : 'نافذة'),
      h('td', {}, !p.voided_at && ['admin', 'branch_manager'].includes(me.role) && h('button', { class: 'link', onclick: () => {
        const reason = prompt('سبب إلغاء الدفعة:'); if (reason) run(() => api('POST', `/api/supplier-payments/${p.id}/void`, { reason }), { okMessage: 'أُلغيت الدفعة' });
      } }, 'إلغاء')))), { empty: 'لا توجد دفعات' }),
    h('h3', {}, 'دفعة جديدة للمورد'),
    h('form', {
      class: 'grid-form',
      onsubmit: (e) => {
        e.preventDefault();
        const a = toMinor(amount.value);
        if (!Number.isFinite(a) || a <= 0) return flash('المبلغ غير صالح');
        if (!confirm(`تأكيد دفع ${money(a, currency.value)} للمورد «${st.supplier.name}»؟\nانتبه للأصفار الزائدة.`)) return;
        const body = { client_uuid: payUuid, syp_scale: 'new', supplier_id: supplierId, currency: currency.value, amount: a, method: method.value, note: note.value || undefined };
        run(async () => { const r = await api('POST', '/api/supplier-payments', body); payUuid = uuid(); return r; }, { okMessage: 'سُجّلت الدفعة' });
      },
    }, field('العملة', currency), field('المبلغ', amount), field('الطريقة', method), field('ملاحظة', note), h('button', { class: 'primary', type: 'submit' }, 'تسجيل الدفعة')),
    h('div', { class: 'row' }, h('button', { class: 'secondary', onclick: () => { openSupplier = null; state.refresh(); } }, 'إغلاق الكشف'))));
}

// ---------- تقرير المشتريات ----------
let repFrom = null;
let repTo = null;
async function reportView(main) {
  const today = new Date().toLocaleDateString('en-CA');
  repFrom ??= `${today.slice(0, 8)}01`; repTo ??= today;
  const from = h('input', { type: 'date', value: repFrom }); const to = h('input', { type: 'date', value: repTo });
  main.append(card('تقرير المشتريات', h('form', { class: 'grid-form', 'data-nodraft': true, onsubmit: (e) => { e.preventDefault(); repFrom = from.value; repTo = to.value; state.refresh(); } },
    field('من', from), field('إلى', to), h('button', { class: 'primary', type: 'submit' }, 'عرض'))));
  const r = await api('GET', `/api/reports/purchases?from=${repFrom}&to=${repTo}`);
  main.append(card('الإجمالي', table(['العملة', 'عدد الفواتير', 'المجموع'], r.totals.map((t) => h('tr', {}, h('td', {}, t.currency), h('td', {}, fmtQty(t.purchases)), h('td', {}, money(t.total, t.currency)))), { empty: 'لا مشتريات بهذه المدة' })));
  main.append(card('حسب المورد', table(['المورد', 'العملة', 'الفواتير', 'المجموع'], r.by_supplier.map((x) => h('tr', {}, h('td', {}, x.name), h('td', {}, x.currency), h('td', {}, fmtQty(x.purchases)), h('td', {}, money(x.total, x.currency)))), { empty: 'لا بيانات' })));
  main.append(card('حسب المادة', hbars(r.by_product.map((x) => ({ name: `${x.name} (${x.currency})`, value: x.total / 100 })), { fmt: (n) => fmtQty(n) }),
    table(['المادة', 'العملة', 'الكمية (وحدة أساسية)', 'المجموع'], r.by_product.map((x) => h('tr', {}, h('td', {}, x.name), h('td', {}, x.currency), h('td', {}, `${fmtQty(x.qty_base)} ${x.base_unit}`), h('td', {}, money(x.total, x.currency)))), { empty: 'لا بيانات' })));
}
