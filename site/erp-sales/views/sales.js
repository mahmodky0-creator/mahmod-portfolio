// المرحلة 4: الفواتير، الحسابات والدفعات، ذمة المندوب، سعر الصرف والخصومات
import { h, api, cachedGet, field, flash, run, state, card, table, toMinor, money, fmtTime, fmtQty, num, currencyName } from '../lib.js';
import { itemsEditor } from '../lib.js';

const SELLERS = ['admin', 'branch_manager', 'rep'];
const FINANCE = ['admin', 'branch_manager', 'accountant'];
const MANAGERS = ['admin', 'branch_manager'];
const METHOD = { cash: 'نقداً', transfer: 'حوالة', cheque: 'شيك', journal: 'سند قيد' };
const JOURNAL_ROLES = ['admin', 'accountant'];
const JOURNAL_HINT = 'سند القيد له طرفان: دائن = العميل الحالي (ينقص دينه بالمبلغ)، ومدين = حساب المستلم (يزيد دينه بنفس المبلغ). مثال: فاتورة 100$ يدفع العميل 50$ ويُرحَّل الباقي لحساب المستلم. لا يدخل مال ولا ذمة مندوب. السبب إلزامي، ويظهر السند بكشف حساب الطرفين وبسجل العمليات.';
const methodOptions = (role) => Object.entries(METHOD).filter(([k]) => k !== 'journal' || JOURNAL_ROLES.includes(role));
const TERMS = { cash: 'نقدي', credit: 'آجل' };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`);

const select = (options, value) =>
  h('select', {}, options.map(([v, t]) => h('option', { value: v, ...(String(v) === String(value) ? { selected: true } : {}) }, t)));

function rateBanner(rate) {
  if (rate.old_scale) return h('p', { class: 'flash err' }, `آخر سعر صرف محفوظ بالقيمة القديمة للليرة (قبل حذف الصفرين) ومرفوض. حدّد سعر اليوم بالقيمة الجديدة (بين ${rate.range[0]} و${rate.range[1]}).`);
  if (!rate.rate) {
    return h('p', { class: 'flash err' }, 'لا يوجد سعر صرف حديث للدولار، ولا يمكن إصدار فواتير أو قبض دفعات حتى يحدده المحاسب.');
  }
  if (rate.carried) {
    return h('p', { class: 'flash warn' }, `لم يُحدَّد سعر اليوم بعد، فنستعمل آخر سعر (${rate.rate_date}): 1 $ = ${fmtQty(rate.rate)} ل.س. العمل مستمر، والمحاسب يحدّث السعر عند توفره.`);
  }
  return h('p', { class: 'flash ok' }, `سعر صرف اليوم: 1 $ = ${fmtQty(rate.rate)} ل.س${rate.source === 'auto' ? ' (تلقائي)' : ''}`);
}

const balanceLine = (b) => {
  const parts = [];
  for (const cur of ['USD', 'SYP']) if (b.outstanding[cur]) parts.push(`عليه ${money(b.outstanding[cur], cur)}`);
  for (const cur of ['USD', 'SYP']) if (b.credit[cur]) parts.push(`له رصيد ${money(b.credit[cur], cur)}`);
  const limit = `سقف الدين ${money(b.credit_limit_usd, 'USD')}`;
  const avail = b.available_usd != null ? ` — المتاح للدين الآن ${money(b.available_usd, 'USD')}` : '';
  return `${parts.length ? parts.join('، ') : 'لا دين عليه'} — ${limit}${avail}`;
};

// ---------- الفواتير ----------
let openInvoice = null;

export async function viewInvoices(main, { me }) {
  const sells = SELLERS.includes(me.role);
  const [cust, prods, rate, list] = await Promise.all([
    sells ? cachedGet('/api/customers') : { customers: [] },
    sells ? cachedGet('/api/products') : { products: [] },
    cachedGet('/api/rates/current'),
    cachedGet('/api/invoices'),
  ]);
  main.append(rateBanner(rate));

  if (sells) {
    const customers = cust.customers.filter((c) => c.is_active);
    const customerSel = h('select', { required: true }, h('option', { value: '' }, '— اختر العميل —'),
      customers.map((c) => h('option', { value: c.id }, c.shop_name)));
    const info = h('div', { class: 'muted', 'data-draft-skip': true });
    customerSel.addEventListener('change', async () => {
      info.textContent = '';
      if (!customerSel.value) return;
      try { info.textContent = balanceLine((await api('GET', `/api/customers/${customerSel.value}/balance`)).balance); } catch { /* بلا نت */ }
    });
    const currency = select([['USD', 'دولار $'], ['SYP', 'ليرة سورية']], 'USD');
    const terms = select([['cash', 'نقدي (يدفع كامل المبلغ)'], ['credit', 'آجل (دين)']], 'cash');
    const paid = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'اتركه فارغاً = كامل المبلغ للنقدي، صفر للآجل' });
    const method = select(Object.entries(METHOD).filter(([k]) => k !== 'journal'), 'cash');
    const paper = h('input', { type: 'text', maxlength: 40, placeholder: 'اختياري' });
    const notes = h('input', { type: 'text', maxlength: 500, placeholder: 'اختياري' });
    const override = MANAGERS.includes(me.role)
      ? h('label', { class: 'check' }, h('input', { type: 'checkbox' }), 'السماح بتجاوز سقف الدين (قرار المدير)') : null;
    const editor = itemsEditor(prods.products);
    let invUuid = uuid(); // ثابت عند إعادة المحاولة (لا تتكرر الفاتورة)، يتجدد بعد النجاح

    main.append(card('فاتورة جديدة',
      h('p', { class: 'muted' }, 'تُصدر الفاتورة مباشرة على الخادم عند الضغط على «إصدار الفاتورة» وتحتاج اتصالاً بالإنترنت. ما تكتبه قبل الإصدار يُحفظ كمسودة فقط.'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          let items;
          try { items = editor.getItems(); } catch (err) { return flash(err.message); }
          const body = { syp_scale: 'new',
            client_uuid: invUuid, customer_id: Number(customerSel.value), currency: currency.value, payment_terms: terms.value,
            items, payment_method: method.value, paper_no: paper.value || undefined, notes: notes.value || undefined,
          };
          if (paid.value.trim()) {
            const p = toMinor(paid.value);
            if (!Number.isFinite(p) || p < 0) return flash('المبلغ المدفوع غير صالح');
            body.paid_amount = p;
          } else if (terms.value === 'credit') body.paid_amount = 0;
          if (override?.firstChild.checked) body.override_credit = true;
          if (!confirm('إصدار الفاتورة؟ بعد الإصدار لا يمكن تعديلها.')) return;
          run(async () => { const r = await api('POST', '/api/invoices', body); invUuid = uuid(); return r; }, {
            okMessage: (r) => `تم إصدار الفاتورة ${r.invoice.invoice_no} — المجموع ${money(r.invoice.total, r.invoice.currency)}`,
          });
        },
      },
        h('div', { class: 'grid-form' },
          field('العميل', customerSel), field('العملة', currency), field('طريقة الدفع', terms)),
        info,
        h('h3', {}, 'المواد'), editor.node,
        h('div', { class: 'grid-form' },
          field('المبلغ المدفوع الآن', paid), field('طريقة القبض', method), field('رقم الفاتورة الورقية', paper), field('ملاحظات', notes)),
        override,
        h('button', { class: 'primary', type: 'submit', disabled: !rate.rate }, 'إصدار الفاتورة'))));
  }

  // تفاصيل فاتورة مفتوحة
  if (openInvoice) {
    try {
      const inv = (await api('GET', `/api/invoices/${openInvoice}`)).invoice;
      main.append(invoiceCard(inv, me));
    } catch { openInvoice = null; }
  }

  main.append(card('الفواتير',
    table(['الرقم', 'العميل', 'الوقت', 'المجموع', 'المتبقي', 'الحالة', ''], list.invoices.map((i) => h('tr', {},
      h('td', {}, i.invoice_no), h('td', {}, i.shop_name), h('td', {}, fmtTime(i.created_at)),
      h('td', {}, money(i.total, i.currency)),
      h('td', {}, i.status === 'issued' ? money(i.total - i.returned_total - i.paid, i.currency) : '—'),
      h('td', {}, i.status === 'cancelled' ? h('span', { class: 'badge off' }, 'ملغاة')
        : i.needs_review ? h('span', { class: 'badge off' }, 'تحتاج مراجعة') : h('span', { class: 'badge ok' }, 'صادرة')),
      h('td', {}, h('button', { class: 'link', onclick: () => { openInvoice = i.id; state.refresh(); } }, 'عرض')))),
    { empty: 'لا توجد فواتير بعد' })));
}

function invoiceCard(inv, me) {
  return h('section', { class: 'card invoice-print' },
    h('div', { class: 'row' },
      h('h2', {}, `فاتورة ${inv.invoice_no}${inv.status === 'cancelled' ? ' (ملغاة)' : ''}`),
      h('button', { class: 'secondary', onclick: () => window.print() }, 'طباعة'),
      h('button', { class: 'link', onclick: () => { openInvoice = null; state.refresh(); } }, 'إغلاق')),
    h('p', {}, [`${inv.branch_name} — العميل: ${inv.shop_name}`, inv.owner_name ? ` (${inv.owner_name})` : '', ` — المندوب: ${inv.rep_name || '—'}`]),
    h('p', { class: 'muted' }, [fmtTime(inv.created_at), ` — ${TERMS[inv.payment_terms]}`, inv.paper_no ? ` — الورقية: ${inv.paper_no}` : '', ` — التعادل ${fmtQty(inv.syp_per_usd)}${inv.rate_carried ? ' (سعر مرحَّل من يوم سابق)' : ''}`]),
    inv.needs_review && h('p', { class: 'flash err' }, inv.review_note),
    inv.status === 'cancelled' && h('p', { class: 'flash err' }, `سبب الإلغاء: ${inv.cancel_reason}`),
    table(['المادة', 'الوحدة', 'الكمية', 'السعر', 'الخصم', 'المجموع'], inv.items.map((it) => h('tr', {},
      h('td', {}, it.product_name), h('td', {}, it.unit_name), h('td', {}, fmtQty(it.qty)),
      h('td', {}, money(it.unit_price, inv.currency)), h('td', {}, it.discount_amount ? money(it.discount_amount, inv.currency) : '—'),
      h('td', {}, money(it.line_total, inv.currency))))),
    h('p', {}, [h('strong', {}, `المجموع: ${money(inv.total, inv.currency)}`), ` — ${inv.returned_total ? `المرتجع ${money(inv.returned_total, inv.currency)} — ` : ''}المدفوع ${money(inv.paid, inv.currency)} — المتبقي ${money(inv.balance, inv.currency)}`]),
    h('div', { class: 'row no-print' },
      MANAGERS.includes(me.role) && inv.needs_review && h('button', { class: 'secondary', onclick: () => run(() => api('POST', `/api/invoices/${inv.id}/approve`), { okMessage: 'تمت الموافقة' }) }, 'موافقة على التجاوز'),
      MANAGERS.includes(me.role) && inv.status === 'issued' && h('button', { class: 'danger', onclick: () => {
        const reason = prompt('سبب إلغاء الفاتورة (سيعود المخزون للمستودع):');
        if (reason) run(() => api('POST', `/api/invoices/${inv.id}/cancel`, { reason }), { okMessage: 'أُلغيت الفاتورة وأُعيد المخزون' });
      } }, 'إلغاء الفاتورة')));
}

// ---------- حسابات العملاء والدفعات ----------
let acctCustomer = '';
let installmentInvoice = null; // فاتورة مفتوحة لدفع قسط

export async function viewAccounts(main, { me }) {
  const [cust, rate] = await Promise.all([api('GET', '/api/customers'), api('GET', '/api/rates/current')]);
  main.append(rateBanner(rate));
  const sel = h('select', {}, h('option', { value: '' }, '— اختر العميل —'),
    cust.customers.map((c) => h('option', { value: c.id, ...(String(c.id) === acctCustomer ? { selected: true } : {}) }, c.shop_name)));
  sel.addEventListener('change', () => { acctCustomer = sel.value; installmentInvoice = null; state.refresh(); });
  main.append(card('حساب العميل', field('العميل', sel)));
  if (!acctCustomer) return;

  const st = await api('GET', `/api/customers/${acctCustomer}/statement`);
  main.append(card(`وضع ${st.customer.shop_name}`, h('p', {}, balanceLine(st.balance))));

  const currency = select([['USD', 'دولار $'], ['SYP', 'ليرة سورية']], 'USD');
  const amount = h('input', { type: 'text', inputmode: 'decimal', required: true });
  const method = select(methodOptions(me.role), 'cash');
  const note = h('input', { type: 'text', maxlength: 300, placeholder: 'اختياري' });
  const hint = h('p', { class: 'muted' });
  const thisCust = cust.customers.find((c) => String(c.id) === acctCustomer);
  const receiverOptions = () => cust.customers.filter((c) => c.is_active !== false && String(c.id) !== acctCustomer && c.branch_id === thisCust?.branch_id);
  const receiver = h('select', {}, h('option', { value: '' }, '— اختر حساب المستلم —'), receiverOptions().map((c) => h('option', { value: c.id }, c.shop_name)));
  const receiverField = field('حساب المستلم (مدين)', receiver);
  receiverField.hidden = true;
  method.addEventListener('change', () => {
    const j = method.value === 'journal';
    hint.textContent = j ? JOURNAL_HINT : '';
    note.required = j;
    receiver.required = j;
    receiverField.hidden = !j;
    note.placeholder = j ? 'سبب القيد أو رقم السند (إلزامي)' : 'اختياري';
  });
  let payUuid = uuid();
  main.append(card('تسجيل دفعة',
    h('p', { class: 'muted' }, 'تُوزَّع الدفعة تلقائياً على الفواتير الأقدم أولاً (نفس العملة ثم العملة الأخرى بسعر اليوم).'),
    h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        const a = toMinor(amount.value);
        if (!Number.isFinite(a) || a <= 0) return flash('المبلغ غير صالح');
        const custName = cust.customers.find((c) => String(c.id) === acctCustomer)?.shop_name || '';
        const jr = method.value === 'journal';
        if (jr && !receiver.value) return flash('اختر حساب المستلم');
        const rName = jr ? receiver.selectedOptions[0].textContent : '';
        const ask = jr
          ? `تأكيد سند قيد؟\nدائن: «${custName}» ${money(a, currency.value)}\nمدين: «${rName}» ${money(a, currency.value)}\nبدون استلام مال.`
          : `تأكيد قبض ${money(a, currency.value)} من «${custName}»؟\nراجع المبلغ (انتبه للأصفار الزائدة).`;
        if (!confirm(ask)) return;
        const body = { syp_scale: 'new', client_uuid: payUuid, customer_id: Number(acctCustomer), currency: currency.value, amount: a, method: method.value, note: note.value || undefined, ...(jr ? { to_customer_id: Number(receiver.value) } : {}) };
        run(async () => { const r = await api('POST', '/api/payments', body); payUuid = uuid(); return r; }, { okMessage: 'سُجّلت الدفعة' });
      },
    },
      h('div', { class: 'grid-form' }, field('العملة', currency), field('المبلغ', amount), field('طريقة الدفع', method), receiverField, field('ملاحظة', note)),
      hint,
      h('button', { class: 'primary', type: 'submit', disabled: !rate.rate }, 'تسجيل الدفعة'))));

  // دفع قسط من فاتورة محددة
  const inst = st.invoices.find((i) => i.id === installmentInvoice && i.status === 'issued');
  if (inst) {
    const left = inst.total - inst.returned_total - inst.paid;
    const iAmount = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: `حتى ${fmtQty(left / 100)}` });
    const iMethod = select(methodOptions(me.role), 'cash');
    const iNote = h('input', { type: 'text', maxlength: 300, placeholder: 'اختياري' });
    const iHint = h('p', { class: 'muted' });
    const iReceiver = h('select', {}, h('option', { value: '' }, '— اختر حساب المستلم —'), receiverOptions().map((c) => h('option', { value: c.id }, c.shop_name)));
    const iReceiverField = field('حساب المستلم (مدين)', iReceiver);
    iReceiverField.hidden = true;
    iMethod.addEventListener('change', () => {
      const j = iMethod.value === 'journal';
      iHint.textContent = j ? JOURNAL_HINT : '';
      iNote.required = j;
      iReceiver.required = j;
      iReceiverField.hidden = !j;
      iNote.placeholder = j ? 'سبب القيد أو رقم السند (إلزامي)' : 'اختياري';
    });
    let iUuid = uuid();
    main.append(card(`دفع قسط من الفاتورة ${inst.invoice_no}`,
      h('p', {}, `المجموع ${money(inst.total, inst.currency)} — المدفوع ${money(inst.paid, inst.currency)} — المتبقي ${money(left, inst.currency)}. القسط يُسجَّل بعملة الفاتورة ويُخصم كله منها.`),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const a = toMinor(iAmount.value);
          if (!Number.isFinite(a) || a <= 0) return flash('المبلغ غير صالح');
          if (a > left) return flash(`القسط أكبر من المتبقي (${money(left, inst.currency)})`);
          const jr = iMethod.value === 'journal';
          if (jr && !iReceiver.value) return flash('اختر حساب المستلم');
          const ask = jr
            ? `تأكيد سند قيد على الفاتورة ${inst.invoice_no}؟\nدائن: «${thisCust?.shop_name}» ${money(a, inst.currency)}\nمدين: «${iReceiver.selectedOptions[0].textContent}» ${money(a, inst.currency)}\nيبقى على الفاتورة ${money(left - a, inst.currency)}.`
            : `تأكيد قسط ${money(a, inst.currency)} على الفاتورة ${inst.invoice_no}؟\nيبقى بعده ${money(left - a, inst.currency)}.`;
          if (!confirm(ask)) return;
          const body = { syp_scale: 'new', client_uuid: iUuid, customer_id: Number(acctCustomer), invoice_id: inst.id, currency: inst.currency, amount: a, method: iMethod.value, note: iNote.value || undefined, ...(jr ? { to_customer_id: Number(iReceiver.value) } : {}) };
          run(async () => { const r = await api('POST', '/api/payments', body); iUuid = uuid(); installmentInvoice = null; return r; }, { okMessage: 'سُجّل القسط' });
        },
      },
        h('div', { class: 'grid-form' }, field('مبلغ القسط', iAmount), field('طريقة الدفع', iMethod), iReceiverField, field('ملاحظة', iNote)),
        iHint,
        h('div', { class: 'row' },
          h('button', { class: 'primary', type: 'submit', disabled: !rate.rate }, 'تسجيل القسط'),
          h('button', { class: 'secondary', type: 'button', onclick: () => { iAmount.value = String(left / 100); } }, 'تسديد كامل المتبقي'),
          h('button', { class: 'secondary', type: 'button', onclick: () => { installmentInvoice = null; state.refresh(); } }, 'إلغاء')))));
  }

  main.append(card('الفواتير',
    table(['الرقم', 'الوقت', 'المجموع', 'المدفوع', 'المتبقي', 'الحالة', ''], st.invoices.map((i) => {
      const left = i.total - i.returned_total - i.paid;
      return h('tr', {},
        h('td', {}, i.kind === 'journal' ? `${i.invoice_no} (سند قيد)` : i.invoice_no), h('td', {}, fmtTime(i.created_at)), h('td', {}, money(i.total, i.currency)),
        h('td', {}, i.status === 'issued' ? money(i.paid, i.currency) : '—'),
        h('td', {}, i.status === 'issued' ? money(left, i.currency) : '—'),
        h('td', {}, i.status === 'issued' ? (left <= 0 ? 'مسدّدة' : i.paid > 0 ? 'مسدّدة جزئياً' : (i.kind === 'journal' ? 'قيد مدين' : 'صادرة')) : 'ملغاة'),
        h('td', {}, i.status === 'issued' && left > 0 && h('button', { class: 'link', onclick: () => { installmentInvoice = i.id; state.refresh(); } }, 'دفع قسط')));
    }), { empty: 'لا توجد فواتير' })));

  main.append(card('الدفعات',
    table(['الوقت', 'المبلغ', 'الطريقة', 'القابض', 'ملاحظة', ''], st.payments.map((p) => h('tr', { class: p.voided_at ? 'muted' : '' },
      h('td', {}, fmtTime(p.created_at)), h('td', {}, money(p.amount, p.currency)), h('td', {}, METHOD[p.method]),
      h('td', {}, p.collected_by_name || '—'),
      h('td', {}, p.voided_at ? 'ملغاة' : p.method === 'journal' ? `${p.voucher_no} ← ${p.to_customer_name}: ${p.note || ''}` : p.note || ''),
      h('td', {}, FINANCE.includes(me.role) && !p.voided_at && h('button', { class: 'link', onclick: () => {
        const reason = prompt('سبب إلغاء الدفعة:');
        if (reason) run(() => api('POST', `/api/payments/${p.id}/void`, { reason }), { okMessage: 'أُلغيت الدفعة' });
      } }, 'إلغاء')))), { empty: 'لا توجد دفعات' })));
}

// ---------- ذمة المندوب ----------
let ledgerRep = null;
const LEDGER_TYPES = { collection: 'قبض من عميل', void_collection: 'إلغاء قبض', handover: 'تسليم للشركة', shortage: 'عجز عليه', waive: 'إعفاء' };

export async function viewLedger(main, { me }) {
  let repId;
  if (me.role === 'rep') repId = me.id;
  else {
    const { reps } = await api('GET', '/api/rep-ledger/balances');
    main.append(card('ذمم المندوبين', h('p', { class: 'muted' }, 'الذمة = ما قبضه المندوب ولم يسلّمه للشركة بعد.'),
      table(['المندوب', 'بالدولار', 'بالليرة', ''], reps.map((r) => h('tr', { class: ledgerRep === r.rep_id ? 'sel' : '' },
        h('td', {}, r.full_name), h('td', {}, money(r.usd, 'USD')), h('td', {}, money(r.syp, 'SYP')),
        h('td', {}, h('button', { class: 'link', onclick: () => { ledgerRep = r.rep_id; state.refresh(); } }, 'فتح'))))),
      { empty: 'لا يوجد مندوبون' }));
    repId = ledgerRep;
    if (!repId) return;
  }
  const data = await api('GET', `/api/rep-ledger${me.role === 'rep' ? '' : `?rep_id=${repId}`}`);
  main.append(card('الذمة الحالية',
    h('p', {}, [h('strong', {}, `بالدولار: ${money(data.balances.USD, 'USD')}`), '   —   ', h('strong', {}, `بالليرة: ${money(data.balances.SYP, 'SYP')}`)])));

  const action = (type, title, needNote) => {
    const cur = select([['USD', 'دولار $'], ['SYP', 'ليرة سورية']], 'USD');
    const amt = h('input', { type: 'text', inputmode: 'decimal', required: true });
    const note = h('input', { type: 'text', maxlength: 300, required: needNote, placeholder: needNote ? 'السبب (مطلوب)' : 'اختياري' });
    return card(title, h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        const a = toMinor(amt.value);
        if (!Number.isFinite(a) || a <= 0) return flash('المبلغ غير صالح');
        run(() => api('POST', `/api/rep-ledger/${type}`, { syp_scale: 'new', rep_id: repId, currency: cur.value, amount: a, note: note.value || undefined }), { okMessage: 'تم التسجيل' });
      },
    }, h('div', { class: 'grid-form' }, field('العملة', cur), field('المبلغ', amt), field('ملاحظة', note)),
    h('button', { class: 'primary', type: 'submit' }, 'تسجيل')));
  };
  if (FINANCE.includes(me.role)) main.append(action('handover', 'استلام نقد من المندوب (ينقص ذمته)', false));
  if (MANAGERS.includes(me.role)) {
    main.append(action('shortage', 'تسجيل عجز على المندوب (يزيد ذمته)', true));
    main.append(action('waive', 'إعفاء من جزء من الذمة', true));
  }
  main.append(card('الحركات', table(['الوقت', 'النوع', 'المبلغ', 'ملاحظة', 'بواسطة'], data.entries.map((e) => h('tr', {},
    h('td', {}, fmtTime(e.created_at)), h('td', {}, LEDGER_TYPES[e.type]),
    h('td', { class: e.amount < 0 ? 'pos' : '' }, money(e.amount, e.currency)), h('td', {}, e.note || ''), h('td', {}, e.created_by_name || '—'))),
    { empty: 'لا توجد حركات' })));
}

// ---------- سعر الصرف والخصومات ----------
export async function viewRates(main, { me }) {
  const canSetRate = FINANCE.includes(me.role);
  const canDiscount = ['admin', 'accountant'].includes(me.role);
  const [cur, rates, disc, lists, cats, prods, cust] = await Promise.all([
    api('GET', '/api/rates/current'), api('GET', '/api/rates'), api('GET', '/api/discounts'),
    api('GET', '/api/price-lists'), api('GET', '/api/categories'), api('GET', '/api/products'), api('GET', '/api/customers'),
  ]);
  main.append(rateBanner(cur));
  if (canSetRate) {
    const rate = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: 'ليرة لكل دولار' });
    main.append(card('تحديد سعر صرف اليوم',
      h('p', { class: 'muted' }, 'لا يتوقف العمل إذا لم تحدده: يُستعمل آخر سعر لمدة 3 أيام كحد أقصى، والفواتير بسعر مرحَّل تُعلَّم بذلك. السعر اليدوي يتقدم دائماً على التلقائي.'),
      h('form', {
      class: 'row',
      onsubmit: (e) => {
        e.preventDefault();
        const r = num(rate.value);
        if (!Number.isFinite(r) || r <= 0) return flash('سعر الصرف غير صالح');
        if (cur.range && (r < cur.range[0] || r > cur.range[1])) return flash(`سعر الصرف يجب أن يكون بالقيمة الجديدة للليرة (بين ${cur.range[0]} و${cur.range[1]}).`);
        run(() => api('POST', '/api/rates', { syp_per_usd: r }), { okMessage: 'تم تحديد سعر اليوم' });
      },
    }, field('1 دولار = كم ليرة', rate), h('button', { class: 'primary', type: 'submit' }, 'حفظ')),
    table(['التاريخ', 'السعر', 'المصدر'], rates.rates.slice(0, 10).map((r) => h('tr', {}, h('td', {}, r.rate_date), h('td', {}, fmtQty(r.syp_per_usd)), h('td', {}, r.source === 'auto' ? 'تلقائي' : (r.set_by_name || 'يدوي')))))));
  }

  if (canDiscount) {
    const opt = (items, label) => [h('option', { value: '' }, label), items.map((i) => h('option', { value: i.id }, i.name ?? i.shop_name))];
    const name = h('input', { type: 'text', required: true, maxlength: 80 });
    const type = select([['percent', 'نسبة مئوية %'], ['fixed', 'مبلغ ثابت على البند']], 'percent');
    const value = h('input', { type: 'text', inputmode: 'decimal', required: true });
    const fcur = select([['USD', 'دولار $'], ['SYP', 'ليرة']], 'USD');
    const list = h('select', {}, opt(lists.price_lists, 'كل النشرات'));
    const prod = h('select', {}, opt(prods.products, 'كل المواد'));
    const cat = h('select', {}, opt(cats.categories, 'كل التصنيفات'));
    const cu = h('select', {}, opt(cust.customers, 'كل العملاء'));
    const from = h('input', { type: 'date' });
    const to = h('input', { type: 'date' });
    const nz = (v) => (v ? Number(v) : undefined);
    main.append(card('خصم جديد',
      h('p', { class: 'muted' }, 'عند تطابق أكثر من خصم على نفس البند يُطبَّق الأكبر فقط (لا تُجمع الخصومات).'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const v = num(value.value);
          if (!Number.isFinite(v) || v <= 0) return flash('قيمة الخصم غير صالحة');
          const body = {
            name: name.value, discount_type: type.value, value: type.value === 'percent' ? Math.round(v * 100) : Math.round(v * 100),
            fixed_currency: type.value === 'fixed' ? fcur.value : undefined,
            price_list_id: nz(list.value), product_id: nz(prod.value), category_id: nz(cat.value), customer_id: nz(cu.value),
            valid_from: from.value || undefined, valid_to: to.value || undefined,
          };
          run(() => api('POST', '/api/discounts', body), { okMessage: 'أُضيف الخصم' });
        },
      },
      h('div', { class: 'grid-form' }, field('اسم الخصم', name), field('النوع', type), field('القيمة (٪ أو مبلغ)', value), field('عملة المبلغ الثابت', fcur),
        field('النشرة', list), field('المادة', prod), field('التصنيف', cat), field('العميل', cu), field('من تاريخ', from), field('إلى تاريخ (غير شامل)', to)),
      h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));
  }

  main.append(card('الخصومات', table(['الاسم', 'القيمة', 'الشروط', 'الحالة', ''], disc.discounts.map((d) => h('tr', {},
    h('td', {}, d.name),
    h('td', {}, d.discount_type === 'percent' ? `${d.value / 100}%` : money(d.value, d.fixed_currency)),
    h('td', { class: 'wrap' }, [d.price_list_name, d.customer_name, d.product_name, d.category_name].filter(Boolean).join(' / ') || 'الكل'),
    h('td', {}, d.is_active ? h('span', { class: 'badge ok' }, 'فعّال') : h('span', { class: 'badge off' }, 'موقوف')),
    h('td', {}, canDiscount && h('button', { class: 'link', onclick: () => run(() => api('PUT', `/api/discounts/${d.id}`, { is_active: !d.is_active })) }, d.is_active ? 'إيقاف' : 'تفعيل')))),
  { empty: 'لا توجد خصومات' })));
}
