// نسخة عرض للتصفح فقط: تعترض طلبات /api/* وترجع بيانات تجريبية من الذاكرة.
// لا يوجد خادم ولا قاعدة بيانات ولا بيانات حقيقية. أي عملية كتابة تُرفض برسالة واضحة.
(function () {
  'use strict';
  const DENY = 'نسخة عرض للتصفح فقط: لا يمكن حفظ أو تعديل أي شيء.';
  const DAY = 864e5; const NOW = Date.now();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const ago = (n) => new Date(NOW - n * DAY);
  const ds = (n) => ago(n).toISOString().slice(0, 10);
  const ts = (n, h = 10, m = 0) => `${ds(n)} ${pad(n === 0 ? Math.min(h, new Date(NOW).getUTCHours()) : h)}:${pad(m)}:00`;
  const RATE = 118; // ل.س للدولار (بالقيمة الجديدة) — قيمة تجريبية
  const rateAt = (a) => Math.round((RATE - a * 0.03 + Math.sin(a / 3)) * 10) / 10;

  // مولّد أرقام عشوائية ثابت (نفس البيانات كل مرة)
  let seed = 20261212;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const usdEq = (amt, cur, age) => (cur === 'USD' ? amt / 100 : amt / 100 / rateAt(age));

  // ---------- الفروع والمستخدمون والمستودعات ----------
  const branches = [
    { id: 1, name: 'فرع دمشق', governorate: 'دمشق', phone: '0110000001', is_active: true },
    { id: 2, name: 'فرع طرطوس', governorate: 'طرطوس', phone: '0430000002', is_active: true },
  ];
  const bn = (id) => branches.find((b) => b.id === id)?.name || null;
  const users = [
    [1, 'المدير العام', 'admin.demo', 'admin', null], [2, 'سامر الحلبي', 'samer.h', 'branch_manager', 1],
    [3, 'هدى إبراهيم', 'huda.i', 'branch_manager', 2], [4, 'ريم ديب', 'reem.d', 'accountant', 1],
    [5, 'ناصر العلي', 'nasser.a', 'storekeeper', 1], [6, 'أحمد سليمان', 'ahmad.s', 'rep', 1],
    [7, 'خالد منصور', 'khaled.m', 'rep', 1], [8, 'لينا يوسف', 'lina.y', 'rep', 2], [9, 'مازن قاسم', 'mazen.q', 'rep', 2],
  ].map(([id, full_name, username, role, branch_id]) => ({ id, full_name, username, role, branch_id, branch_name: bn(branch_id), phone: null, is_active: true }));
  const uname = (id) => users.find((u) => u.id === id)?.full_name || null;
  const me = { ...users[0], must_change_password: false };
  const reps = users.filter((u) => u.role === 'rep');
  const warehouses = [
    { id: 1, type: 'branch', branch_id: 1, rep_id: null }, { id: 2, type: 'branch', branch_id: 2, rep_id: null },
    ...reps.map((r, i) => ({ id: 3 + i, type: 'van', branch_id: r.branch_id, rep_id: r.id })),
  ].map((w) => ({ ...w, branch_name: bn(w.branch_id), rep_name: w.rep_id ? uname(w.rep_id) : null, is_active: true }));

  // ---------- المنتجات والنشرات ----------
  const categories = [[1, 'ألبان وأجبان'], [2, 'معلبات'], [3, 'توابل'], [4, 'مشروبات'], [5, 'مواد جافة'], [6, 'لحوم']].map(([id, name]) => ({ id, name }));
  const P = [
    [1, 'جبنة مثلثات 8 قطع', 'علبة', 'كرتونة', 12, 1, 1.10], [2, 'لبنة 500 غ', 'علبة', 'كرتونة', 12, 1, 1.60],
    [3, 'تونة 160 غ', 'علبة', 'كرتونة', 48, 2, 0.95], [4, 'فول مدمس 400 غ', 'علبة', 'كرتونة', 24, 2, 0.55],
    [5, 'زعتر معجنات 1 كغ', 'كيس', 'كرتونة', 10, 3, 3.20], [6, 'بهارات مشكلة 100 غ', 'علبة', 'كرتونة', 36, 3, 0.70],
    [7, 'عصير برتقال 1 ل', 'علبة', 'كرتونة', 12, 4, 1.15], [8, 'مياه معدنية 1.5 ل', 'قارورة', 'طرد', 6, 4, 0.35],
    [9, 'مرتديلا 180 غ', 'قطعة', 'كرتونة', 24, 6, 0.85], [10, 'رز مصري 5 كغ', 'كيس', 'كرتونة', 4, 5, 6.40],
  ];
  const USD = Object.fromEntries(P.map((r) => [r[0], r[6]]));
  const products = P.map(([id, name, base, cu, f, cat]) => ({
    id, name, base_unit: base, external_code: String(1000 + id), sku: null, category_id: cat,
    category_name: categories.find((c) => c.id === cat).name, is_active: true,
    units: [{ id: id * 10 + 1, name: base, factor_to_base: 1 }, { id: id * 10 + 2, name: cu, factor_to_base: f }],
  }));
  const unitById = new Map(products.flatMap((p) => p.units.map((u) => [u.id, u])));
  const priceLists = [{ id: 1, name: 'نشرة الجملة', is_active: true }, { id: 2, name: 'نشرة المفرق', is_active: true }, { id: 3, name: 'نشرة طرطوس', is_active: true }];
  const MULT = { 1: 1, 2: 1.15, 3: 1.05 };
  const priceUSD = (listId, p, u) => Math.round(USD[p.id] * MULT[listId] * (u.factor_to_base === 1 ? 1 : u.factor_to_base * 0.97) * 100);
  const priceRows = (listId) => products.flatMap((p) => p.units.flatMap((u) => {
    const usd = priceUSD(listId, p, u);
    const base = { product_id: p.id, product_name: p.name, unit_id: u.id, unit_name: u.name, valid_from: ds(60) };
    return [{ ...base, currency: 'USD', price: usd }, { ...base, currency: 'SYP', price: Math.round(usd * RATE) }];
  }));

  // ---------- العملاء ----------
  const customers = [
    [1, 'سوبرماركت النور', 'وسام', 'دمشق - المزة', 1, 6, 1, 1500], [2, 'بقالة الأمل', 'سمير', 'دمشق - باب توما', 1, 6, 2, 400],
    [3, 'ميني ماركت الريان', 'علاء', 'دمشق - الميدان', 1, 6, 1, 1000], [4, 'مخبز ومحل الشام', 'ياسر', 'دمشق - كفرسوسة', 1, 7, 2, 300],
    [5, 'سوبرماركت الفردوس', 'هاني', 'ريف دمشق - جرمانا', 1, 7, 1, 1200], [6, 'بقالة السلام', 'نبيل', 'دمشق - القابون', 1, 7, 2, 250],
    [7, 'محل الوفاء', 'جمال', 'دمشق - المهاجرين', 1, null, 2, 300], [8, 'سوبرماركت البحر', 'رامي', 'طرطوس - الكورنيش', 2, 8, 3, 1500],
    [9, 'بقالة الزيتونة', 'فادي', 'طرطوس - الغدير', 2, 8, 3, 500], [10, 'ميني ماركت الساحل', 'مروان', 'طرطوس - الشيخ سعد', 2, 9, 3, 800],
    [11, 'بقالة الينبوع', 'ماهر', 'بانياس - الساحة', 2, 9, 3, 350], [12, 'سوبرماركت الوئام', 'شادي', 'صافيتا - المركز', 2, 9, 1, 900],
    [13, 'محل البركة', 'ربيع', 'دمشق - الصالحية', 1, 6, 2, 200], [14, 'بقالة الندى', 'أيمن', 'طرطوس - الدريكيش', 2, 8, 3, 300],
  ].map(([id, shop_name, owner_name, address, branch_id, rep_id, price_list_id, credit]) => ({
    id, shop_name, owner_name, phone: `0933000${pad(id, 3)}`, address, external_code: String(5000 + id), branch_id, branch_name: bn(branch_id),
    rep_id, rep_name: rep_id ? uname(rep_id) : null, price_list_id, price_list_name: priceLists.find((l) => l.id === price_list_id).name,
    credit_limit_usd: credit * 100, is_active: id !== 13,
  }));
  const sellable = customers.filter((c) => c.is_active && c.rep_id);

  // ---------- الفواتير ----------
  const ages = [0, 0, 0, 1, 1, 2];
  while (ages.length < 70) ages.push(int(0, 80));
  ages.sort((a, b) => b - a);
  const invoices = ages.map((age, i) => {
    const c = pick(sellable); const cur = rnd() < 0.2 ? 'SYP' : 'USD'; const rate = rateAt(age);
    const terms = rnd() < 0.5 ? 'cash' : 'credit'; const n = int(1, 4); const used = new Set(); const items = [];
    while (items.length < n) {
      const p = pick(products); if (used.has(p.id)) continue; used.add(p.id);
      const u = rnd() < 0.4 ? p.units[1] : p.units[0];
      const qty = u.factor_to_base === 1 ? int(3, 24) : int(1, 4);
      const base = priceUSD(c.price_list_id, p, u);
      const unit_price = cur === 'USD' ? base : Math.round(base * rate);
      const gross = unit_price * qty; const discount_amount = rnd() < 0.15 ? Math.round(gross * 0.05) : 0;
      items.push({ product_id: p.id, product_name: p.name, unit_id: u.id, unit_name: u.name, qty, unit_price, discount_amount, line_total: gross - discount_amount });
    }
    const total = sum(items, (it) => it.line_total);
    const paid = terms === 'cash' ? total : (rnd() < 0.5 ? 0 : Math.round((total * (0.3 + rnd() * 0.3)) / 100) * 100);
    return {
      id: i + 1, invoice_no: `INV-${pad(1001 + i, 6)}`, kind: 'sale', customer_id: c.id, shop_name: c.shop_name, owner_name: c.owner_name,
      branch_id: c.branch_id, branch_name: c.branch_name, rep_id: c.rep_id, rep_name: c.rep_name, created_at: ts(age, int(8, 17), int(0, 59)), age,
      currency: cur, payment_terms: terms, items, total, paid, returned_total: 0, status: 'issued', needs_review: false, review_note: '',
      cancel_reason: '', paper_no: rnd() < 0.5 ? String(int(100, 999)) : '', syp_per_usd: rate, rate_carried: false,
    };
  });
  const cancelled = invoices.find((i) => i.age > 10 && i.age < 40 && i.payment_terms === 'cash');
  Object.assign(cancelled, { status: 'cancelled', paid: 0, cancel_reason: 'خطأ بالكمية' });
  invoices.filter((i) => i.age < 12 && i.currency === 'USD' && i.payment_terms === 'credit' && i.paid === 0 && i.status === 'issued').slice(0, 2)
    .forEach((i) => Object.assign(i, { needs_review: true, review_note: 'تجاوز سقف دين العميل، بانتظار موافقة المدير' }));

  // ---------- الدفعات ----------
  let payId = 0;
  const payments = invoices.filter((i) => i.status === 'issued' && i.paid > 0).map((i) => {
    const pa = Math.max(0, i.age - (i.payment_terms === 'credit' ? int(0, 6) : 0));
    return { id: ++payId, invoice_id: i.id, customer_id: i.customer_id, created_at: ts(pa, int(9, 18), int(0, 59)), age: pa, amount: i.paid, currency: i.currency,
      method: rnd() < 0.75 ? 'cash' : 'transfer', collected_by: i.rep_id, collected_by_name: i.rep_name, note: '', voided_at: null };
  });
  const voided = payments.find((p) => invoices[p.invoice_id - 1].payment_terms === 'credit' && p.method === 'cash');
  Object.assign(voided, { voided_at: ts(0, 9), note: 'أُلغيت: مبلغ مكرر' });
  invoices[voided.invoice_id - 1].paid -= voided.amount;
  const journals = [];
  const jSrc = invoices.find((i) => i.status === 'issued' && i.currency === 'USD' && i.payment_terms === 'credit' && i.paid === 0 && !i.needs_review && i.total >= 6000);
  if (jSrc) {
    const to = customers.find((c) => c.branch_id === jSrc.branch_id && c.id !== jSrc.customer_id && c.is_active);
    jSrc.paid += 5000;
    journals.push({ id: 900, invoice_no: 'JV-0001', kind: 'journal', customer_id: to.id, shop_name: to.shop_name, created_at: jSrc.created_at, age: jSrc.age, currency: 'USD', total: 5000, paid: 0, returned_total: 0, status: 'issued' });
    payments.push({ id: ++payId, invoice_id: jSrc.id, customer_id: jSrc.customer_id, created_at: jSrc.created_at, age: jSrc.age, amount: 5000, currency: 'USD', method: 'journal',
      voucher_no: 'JV-0001', to_customer_name: to.shop_name, collected_by_name: null, note: 'ترحيل جزء من الدين لحساب المستلم', voided_at: null });
  }

  // ---------- المرتجعات ----------
  const retCand = invoices.filter((i) => i.status === 'issued' && i.currency === 'USD' && i.payment_terms === 'credit' && i.paid === 0 && !i.needs_review && i.age < 60 && i.items[0].unit_price * 1 < i.total);
  const retDefs = [['pending', 'منتهية الصلاحية', 'good'], ['approved', 'تالفة أثناء النقل', 'damaged'], ['approved', 'خطأ بالطلب', 'good'], ['rejected', 'رغبة العميل', 'good']];
  const returns = retDefs.map(([status, reason, condition], k) => {
    const inv = retCand[k]; const it = inv.items[0]; const total = it.unit_price;
    if (status === 'approved') inv.returned_total += total;
    return { id: k + 1, invoice_id: inv.id, invoice_no: inv.invoice_no, shop_name: inv.shop_name, currency: 'USD', total, status, reason, user_name: inv.rep_name,
      created_at: ts(Math.max(0, inv.age - 2), 12, 30), items: [{ product_name: it.product_name, unit_name: it.unit_name, qty: 1, condition, line_total: total }] };
  }).reverse();

  // ---------- العملاء: الأرصدة ----------
  const allDocs = () => [...invoices, ...journals];
  const left = (i) => Math.max(0, i.total - i.returned_total - i.paid);
  const outstanding = (cid) => { const o = { USD: 0, SYP: 0 }; for (const i of allDocs()) if (i.customer_id === cid && i.status === 'issued') o[i.currency] += left(i); return o; };
  const balanceOf = (c) => {
    const o = outstanding(c.id);
    return { outstanding: o, credit: { USD: 0, SYP: 0 }, credit_limit_usd: c.credit_limit_usd, available_usd: Math.max(0, Math.round(c.credit_limit_usd - (o.USD + o.SYP / RATE))) };
  };
  const docRow = (i) => ({ id: i.id, invoice_no: i.invoice_no, kind: i.kind, created_at: i.created_at, total: i.total, returned_total: i.returned_total, paid: i.paid, currency: i.currency, status: i.status });
  customers.map((c) => ({ c, o: outstanding(c.id) })).sort((a, b) => (b.o.USD + b.o.SYP / RATE) - (a.o.USD + a.o.SYP / RATE)).slice(1, 3)
    .forEach(({ c, o }) => { c.credit_limit_usd = Math.max(5000, Math.round(((o.USD + o.SYP / RATE) * 0.7) / 100) * 100); });
  const byTime = (a, b) => (a.created_at < b.created_at ? 1 : -1);

  // ---------- الموردون والمشتريات ----------
  const suppliers = [[1, 'شركة الجود للألبان', 1, '0110000101', [1, 2]], [2, 'مصنع الشام للمعلبات', 1, '0110000102', [3, 4, 9]],
    [3, 'مستورد الساحل للتوابل', 2, '0430000103', [5, 6, 10]], [4, 'شركة الواحة للمشروبات', 2, '0430000104', [7, 8]]];
  const purchases = [60, 52, 45, 38, 30, 25, 20, 16, 12, 9, 6, 3].map((age, i) => {
    const s = pick(suppliers); const cur = i === 4 ? 'SYP' : 'USD'; const items = [];
    for (const pid of s[4].slice(0, int(1, 3))) {
      const p = products.find((x) => x.id === pid); const u = p.units[1]; const qty = int(2, 12);
      const base = Math.round(USD[pid] * 0.72 * u.factor_to_base * 0.97 * 100); const unit_cost = cur === 'USD' ? base : Math.round(base * rateAt(age));
      items.push({ product_id: pid, product_name: p.name, unit_id: u.id, unit_name: u.name, qty, unit_cost, line_total: qty * unit_cost });
    }
    const total = sum(items, (x) => x.line_total); const paid_now = pick([0, total, Math.round(total / 200) * 100]);
    return { id: i + 1, purchase_no: `PUR-${pad(501 + i, 6)}`, supplier_id: s[0], supplier_name: s[1], created_at: ts(age, int(9, 15), int(0, 59)), age, currency: cur, total, paid_now,
      status: i === 5 ? 'cancelled' : 'issued', cancel_reason: i === 5 ? 'فاتورة مكررة' : '', supplier_invoice_no: i % 2 ? `S-${int(1000, 9999)}` : '', notes: i % 3 === 0 ? 'استلام كامل' : '', items };
  });
  const unpaidUSD = (sid) => sum(purchases.filter((p) => p.supplier_id === sid && p.status === 'issued' && p.currency === 'USD'), (p) => p.total - p.paid_now);
  const supPayments = [[1, 40], [2, 30], [3, 22], [4, 14], [1, 8], [2, 4]].map(([sid, age], i) => ({
    id: i + 1, supplier_id: sid, created_at: ts(age, 13, 0), age, amount: Math.round((unpaidUSD(sid) * 0.3) / 100) * 100, currency: 'USD', method: pick(['cash', 'transfer']), note: i === 3 ? 'دفعة على الحساب' : '', voided_at: null }))
    .filter((p) => p.amount > 0);
  const supBalance = (sid) => {
    const b = { USD: 0, SYP: 0 };
    for (const p of purchases) if (p.supplier_id === sid && p.status === 'issued') b[p.currency] += p.total - p.paid_now;
    for (const p of supPayments) if (p.supplier_id === sid && !p.voided_at) b[p.currency] -= p.amount;
    return b;
  };

  // ---------- المخزون ----------
  const baseQty = (it) => it.qty * unitById.get(it.unit_id).factor_to_base;
  const avg14 = Object.fromEntries(products.map((p) => [p.id, Math.max(0.5, sum(invoices.filter((i) => i.status === 'issued' && i.age < 14), (i) => sum(i.items.filter((x) => x.product_id === p.id), baseQty)) / 14)]));
  const K = { 1: 5, 7: 6, 3: 9, 2: 45, 4: 60, 5: 30, 6: 70, 8: 80, 9: 55, 10: 40 };
  const stockOf = (wid) => {
    const w = warehouses.find((x) => x.id === wid);
    return products.map((p) => ({ product_id: p.id, name: p.name, base_unit: p.base_unit,
      qty_base: w.type === 'branch' ? Math.round(avg14[p.id] * K[p.id] * (wid === 2 ? 0.6 : 1)) : int(4, 60) })).filter((s) => w.type === 'branch' || s.qty_base > 8);
  };
  const stockCache = new Map(warehouses.map((w) => [w.id, stockOf(w.id)]));
  const MTYPES = ['purchase', 'sale', 'load_out', 'return', 'damage', 'count_adjust', 'sale', 'load_out'];
  const movements = new Map(warehouses.map((w) => [w.id, Array.from({ length: 14 }, (_, k) => {
    const p = pick(products); const type = w.type === 'branch' ? MTYPES[k % MTYPES.length] : pick(['load_in', 'sale', 'sale', 'return']);
    const neg = ['sale', 'load_out', 'damage'].includes(type); const q = int(2, 40);
    return { created_at: ts(Math.floor(k / 2), int(8, 17), int(0, 59)), type, product_name: p.name, base_unit: p.base_unit, qty_base: neg ? -q : q,
      user_name: w.type === 'van' ? w.rep_name : pick(['ناصر العلي', 'سامر الحلبي']), note: type === 'damage' ? 'كسر أثناء التحميل' : type === 'count_adjust' ? 'تسوية جرد' : '' };
  })]));

  // ---------- جلسات التحميل ----------
  const sessions = [
    { id: 1, rep: 6, date: 0, status: 'open', morning: true, evening: false }, { id: 2, rep: 7, date: 0, status: 'open', morning: false, evening: false },
    { id: 3, rep: 6, date: 1, status: 'closed', morning: true, evening: true }, { id: 4, rep: 7, date: 1, status: 'closed', morning: true, evening: true },
    { id: 5, rep: 8, date: 2, status: 'closed', morning: true, evening: true },
  ].map((s) => {
    const items = [1, 3, 5, 7, 9].map((pid) => {
      const p = products.find((x) => x.id === pid); const loaded = int(4, 12) * 12; const van = s.status === 'open' ? loaded - int(0, 30) : int(0, 20);
      const miss = s.id === 4 && pid === 7 ? 2 : 0;
      return { product_id: pid, name: p.name, base_unit: p.base_unit, loaded_qty_base: loaded, van_qty: van,
        counted_morning: s.morning ? loaded : null, rep_counted_evening: s.evening ? van - miss : null, counted_evening: s.status === 'closed' ? van : null };
    });
    return { id: s.id, rep_id: s.rep, rep_name: uname(s.rep), session_date: ds(s.date), status: s.status, morning_confirmed: s.morning, evening_submitted: s.evening,
      closed_at: s.status === 'closed' ? ts(s.date, 19, 10) : null, items };
  });
  const varEvents = [
    { at: ts(1, 19, 10), kind: 'close', rep_name: uname(7), by_name: uname(5), without_rep: false, variances: [{ name: products[6].name, expected: 26, counted: 24, variance: -2 }], rep_mismatch: [{ name: products[6].name, rep_counted: 22, verified: 24 }] },
    { at: ts(2, 8, 40), kind: 'morning', rep_name: uname(8), by_name: uname(3), without_rep: false, variances: [{ name: products[2].name, expected: 96, counted: 95, variance: -1 }], rep_mismatch: [] },
    { at: ts(5, 11, 5), kind: 'spot_check', rep_name: uname(6), by_name: uname(2), without_rep: false, variances: [{ name: products[8].name, expected: 30, counted: 33, variance: 3 }], rep_mismatch: [] },
  ];

  // ---------- ذمم المندوبين ----------
  const ledgerEntries = (rid) => {
    const e = []; const mine = payments.filter((p) => p.collected_by === rid && p.method === 'cash');
    for (const p of mine) {
      e.push({ created_at: p.created_at, type: 'collection', amount: p.amount, currency: p.currency, note: invoices[p.invoice_id - 1].invoice_no, created_by_name: uname(rid) });
      if (p.voided_at) e.push({ created_at: p.voided_at, type: 'void_collection', amount: -p.amount, currency: p.currency, note: 'إلغاء دفعة', created_by_name: uname(4) });
    }
    for (const cur of ['USD', 'SYP']) {
      const net = sum(e.filter((x) => x.currency === cur), (x) => x.amount);
      if (net > 0) e.push({ created_at: ts(1, 15, 0), type: 'handover', amount: -Math.round((net * 0.7) / 100) * 100, currency: cur, note: 'تسليم للمحاسبة', created_by_name: uname(4) });
    }
    if (rid === 7) e.push({ created_at: ts(3, 16, 0), type: 'shortage', amount: 2500, currency: 'USD', note: 'عجز بالتسليم', created_by_name: uname(2) });
    return e.sort(byTime);
  };
  const ledgerBal = (rid) => { const e = ledgerEntries(rid); return { USD: sum(e.filter((x) => x.currency === 'USD'), (x) => x.amount), SYP: sum(e.filter((x) => x.currency === 'SYP'), (x) => x.amount) }; };

  // ---------- الصرف والخصومات ----------
  const rates = Array.from({ length: 10 }, (_, k) => ({ rate_date: ds(k), syp_per_usd: rateAt(k), source: k % 3 === 0 ? 'manual' : 'auto', set_by_name: k % 3 === 0 ? uname(4) : null }));
  const discounts = [
    { id: 1, name: 'خصم الجملة الكبيرة', discount_type: 'percent', value: 500, fixed_currency: null, is_active: true, price_list_name: 'نشرة الجملة', customer_name: null, product_name: null, category_name: null },
    { id: 2, name: 'عرض المشروبات', discount_type: 'percent', value: 1000, fixed_currency: null, is_active: true, price_list_name: null, customer_name: null, product_name: null, category_name: 'مشروبات' },
    { id: 3, name: 'خصم ثابت لعميل', discount_type: 'fixed', value: 200, fixed_currency: 'USD', is_active: false, price_list_name: null, customer_name: 'سوبرماركت النور', product_name: 'تونة 160 غ', category_name: null },
  ];

  // ---------- سجل العمليات ----------
  const AU = [
    ['login', 'المدير العام', null, null, null, ''], ['login', 'سامر الحلبي', null, null, null, ''], ['login', 'أحمد سليمان', null, null, null, ''], ['logout', 'أحمد سليمان', null, null, null, ''],
    ['invoice.issue', 'أحمد سليمان', null, 'invoice', null, 'فاتورة جديدة'], ['payment.create', 'خالد منصور', null, 'payment', null, 'قبض نقدي'], ['stock.receive', 'ناصر العلي', null, 'stock', null, 'إدخال بضاعة من مورد'],
    ['price.set', 'ريم ديب', null, 'price', null, 'تعديل سعر منتج'], ['customer.update', 'سامر الحلبي', null, 'customer', null, 'تعديل سقف الدين'], ['rate.set', 'ريم ديب', null, 'rate', null, `سعر الصرف ${RATE}`],
    ['return.approve', 'هدى إبراهيم', null, 'return', null, 'اعتماد مرتجع'], ['invoice.cancel', 'سامر الحلبي', null, 'invoice', null, 'سبب: خطأ بالكمية'],
  ];
  const audit = Array.from({ length: 30 }, (_, i) => {
    const t = i === 7 || i === 19 ? ['user.password_reset', 'المدير العام', i === 7 ? 'nasser.a' : 'khaled.m', 'user', null, 'كلمة سر مؤقتة'] : i === 13 ? ['backup.download', 'المدير العام', null, null, null, ''] : pick(AU);
    const eid = t[3] ? int(1, 70) : null;
    return { created_at: ts(Math.floor(i / 5), 17 - (i % 5) * 2, int(0, 59)), user_name: t[1], action: t[0], target_username: t[2], entity: t[3], entity_id: t[3] ? eid : null, details: t[5] };
  }).sort(byTime);

  // ---------- النسخ الاحتياطي (وهمي) ----------
  const backups = Array.from({ length: 7 }, (_, k) => ({ name: `crm-${ds(k)}.db`, size: 1310720 + k * 8192, modified: new Date(NOW - k * DAY - 5 * 3600e3).toISOString() }));

  // ---------- اللوحة والتقارير ----------
  const issued = () => invoices.filter((i) => i.status === 'issued');
  const dayRange = Array.from({ length: 30 }, (_, k) => 29 - k);
  const salesUSDAt = (a) => sum(issued().filter((i) => i.age === a), (i) => usdEq(i.total - i.returned_total, i.currency, a));
  const dashboard = () => {
    const cols = payments.filter((p) => !p.voided_at && p.method !== 'journal');
    const sales = dayRange.map((a) => ({ date: ds(a), value: salesUSDAt(a) }));
    const collections = dayRange.map((a) => ({ date: ds(a), value: sum(cols.filter((p) => p.age === a), (p) => usdEq(p.amount, p.currency, a)) }));
    const purch = dayRange.map((a) => ({ date: ds(a), value: sum(purchases.filter((p) => p.age === a && p.status === 'issued'), (p) => usdEq(p.total, p.currency, a)) }));
    const counts = dayRange.map((a) => ({ date: ds(a), value: issued().filter((i) => i.age === a).length }));
    const last30 = issued().filter((i) => i.age < 30);
    const topC = new Map(); const topP = new Map();
    for (const i of last30) {
      topC.set(i.shop_name, (topC.get(i.shop_name) || 0) + usdEq(i.total - i.returned_total, i.currency, i.age));
      for (const it of i.items) topP.set(it.product_name, (topP.get(it.product_name) || 0) + baseQty(it));
    }
    const top = (m) => [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
    const bucket = [0, 0, 0, 0];
    for (const i of allDocs()) if (i.status === 'issued') bucket[i.age <= 30 ? 0 : i.age <= 60 ? 1 : i.age <= 90 ? 2 : 3] += usdEq(left(i), i.currency, i.age);
    const sameDay = (k) => { const wd = new Date(NOW + k * DAY).getUTCDay(); const v = []; for (let a = 1; a <= 28; a++) if (ago(a).getUTCDay() === wd) v.push(salesUSDAt(a)); return v.length ? sum(v, (x) => x) / v.length : 0; };
    const forecast = [1, 2, 3, 4, 5, 6, 7].map((k) => ({ date: ds(-k), value: sameDay(k) }));
    const running = stockCache.get(1).map((s) => ({ name: s.name, qty: s.qty_base, unit: s.base_unit, days: Math.round((s.qty_base / avg14[s.product_id]) * 10) / 10 }))
      .filter((r) => r.days <= 14).sort((a, b) => a.days - b.days);
    return {
      today: ds(0), rate: { rate: RATE, rate_date: ds(0) },
      happened: { totals: { sales: sum(sales, (x) => x.value), collections: sum(collections, (x) => x.value), purchases: sum(purch, (x) => x.value), invoices: last30.length },
        sales, collections, purchases: purch, invoices: counts, top_customers: top(topC), top_products: top(topP) },
      now: { invoices_today: issued().filter((i) => i.age === 0).length, receivable: sum(bucket, (x) => x), payable: sum(suppliers, (s) => { const b = supBalance(s[0]); return Math.max(0, b.USD / 100 + b.SYP / 100 / RATE); }),
        rep_cash: sum(reps, (r) => { const b = ledgerBal(r.id); return Math.max(0, b.USD / 100 + b.SYP / 100 / RATE); }), open_sessions: sessions.filter((s) => s.status === 'open').length,
        needs_review: invoices.filter((i) => i.needs_review).length, aging: [['0–30', 0], ['31–60', 1], ['61–90', 2], ['+90', 3]].map(([name, k]) => ({ name, value: bucket[k] })) },
      will: { forecast_total: sum(forecast, (x) => x.value), running_out: running, sales_forecast: forecast, expected_collection_note: 'التحصيل المتوقع يعتمد على الذمم الحالية وتواريخ الاستحقاق (بيانات تجريبية).' },
    };
  };
  const inRange = (q, row) => { const d = row.created_at.slice(0, 10); return d >= (q.get('from') || '0000') && d <= (q.get('to') || '9999'); };
  const group = (rows, keyf, init, add) => { const m = new Map(); for (const r of rows) { const k = keyf(r); if (!m.has(k)) m.set(k, init(r)); add(m.get(k), r); } return [...m.values()]; };

  // ---------- جدول المسارات (قراءة فقط) ----------
  const err = (status, message) => Object.assign(new Error(message), { status });
  const listUser = (u) => ({ id: u.id, full_name: u.full_name, username: u.username, role: u.role, branch_id: u.branch_id, branch_name: u.branch_name, is_active: u.is_active });
  const invList = (i) => ({ id: i.id, invoice_no: i.invoice_no, shop_name: i.shop_name, created_at: i.created_at, total: i.total, currency: i.currency, paid: i.paid, returned_total: i.returned_total, status: i.status, needs_review: i.needs_review });
  const custFilter = (q) => customers.filter((c) => (!q.get('rep_id') || c.rep_id === +q.get('rep_id')) && (q.get('unassigned') !== '1' || !c.rep_id) && (!q.get('branch_id') || c.branch_id === +q.get('branch_id')));
  const ROUTES = [
    [/^\/api\/me$/, () => ({ user: me })],
    [/^\/api\/branches$/, () => ({ branches })],
    [/^\/api\/users$/, () => ({ users: users.map(listUser) })],
    [/^\/api\/categories$/, () => ({ categories })],
    [/^\/api\/products$/, (m, q) => ({ products: q.get('active') ? products.filter((p) => p.is_active) : products })],
    [/^\/api\/price-lists$/, () => ({ price_lists: priceLists })],
    [/^\/api\/price-lists\/(\d+)\/prices$/, (m) => ({ prices: priceRows(+m[1]) })],
    [/^\/api\/warehouses$/, () => ({ warehouses })],
    [/^\/api\/customers$/, (m, q) => ({ customers: custFilter(q) })],
    [/^\/api\/customers\/(\d+)\/balance$/, (m) => ({ balance: balanceOf(customers.find((c) => c.id === +m[1])) })],
    [/^\/api\/customers\/(\d+)\/statement$/, (m) => {
      const c = customers.find((x) => x.id === +m[1]);
      return { customer: c, balance: balanceOf(c), invoices: allDocs().filter((i) => i.customer_id === c.id).sort(byTime).map(docRow), payments: payments.filter((p) => p.customer_id === c.id).sort(byTime) };
    }],
    [/^\/api\/invoices$/, (m, q) => ({ invoices: invoices.filter((i) => !q.get('status') || i.status === q.get('status')).slice().reverse().map(invList) })],
    [/^\/api\/invoices\/(\d+)$/, (m) => { const i = invoices.find((x) => x.id === +m[1]); if (!i) throw err(404, 'غير موجود'); return { invoice: { ...i, balance: left(i) } }; }],
    [/^\/api\/returns$/, () => ({ returns: returns.map(({ items, ...r }) => r) })],
    [/^\/api\/returns\/(\d+)$/, (m) => ({ return: returns.find((r) => r.id === +m[1]) })],
    [/^\/api\/rates\/current$/, () => ({ rate: RATE, rate_date: ds(0), carried: false, source: 'auto', old_scale: false, range: [50, 500] })],
    [/^\/api\/rates$/, () => ({ rates })],
    [/^\/api\/discounts$/, () => ({ discounts })],
    [/^\/api\/rep-ledger\/balances$/, () => ({ reps: reps.map((r) => { const b = ledgerBal(r.id); return { rep_id: r.id, full_name: r.full_name, usd: b.USD, syp: b.SYP }; }) })],
    [/^\/api\/rep-ledger$/, (m, q) => ({ balances: ledgerBal(+q.get('rep_id')), entries: ledgerEntries(+q.get('rep_id')) })],
    [/^\/api\/suppliers$/, (m, q) => ({ suppliers: suppliers.map(([id, name, bid, phone]) => ({ id, name, branch_name: bn(bid), phone, balance: supBalance(id), is_active: true })) })],
    [/^\/api\/suppliers\/(\d+)\/statement$/, (m) => {
      const s = suppliers.find((x) => x[0] === +m[1]);
      return { supplier: { id: s[0], name: s[1] }, balance: supBalance(s[0]), purchases: purchases.filter((p) => p.supplier_id === s[0]).sort(byTime), payments: supPayments.filter((p) => p.supplier_id === s[0]).sort(byTime) };
    }],
    [/^\/api\/purchases\/last-costs\/list$/, () => {
      const seen = new Map();
      for (const p of purchases.slice().reverse()) if (p.status === 'issued') for (const it of p.items) { const k = `${it.unit_id}${p.currency}`; if (!seen.has(k)) seen.set(k, { product_id: it.product_id, unit_id: it.unit_id, currency: p.currency, unit_cost: it.unit_cost }); }
      return { costs: [...seen.values()] };
    }],
    [/^\/api\/purchases$/, () => ({ purchases: purchases.slice().reverse().map(({ items, ...p }) => p) })],
    [/^\/api\/purchases\/(\d+)$/, (m) => ({ purchase: purchases.find((p) => p.id === +m[1]) })],
    [/^\/api\/reports\/purchases$/, (m, q) => {
      const rows = purchases.filter((p) => p.status === 'issued' && inRange(q, p));
      return {
        totals: group(rows, (p) => p.currency, (p) => ({ currency: p.currency, purchases: 0, total: 0 }), (g, p) => { g.purchases++; g.total += p.total; }),
        by_supplier: group(rows, (p) => `${p.supplier_id}${p.currency}`, (p) => ({ name: p.supplier_name, currency: p.currency, purchases: 0, total: 0 }), (g, p) => { g.purchases++; g.total += p.total; }),
        by_product: group(rows.flatMap((p) => p.items.map((it) => ({ ...it, currency: p.currency }))), (it) => `${it.product_id}${it.currency}`,
          (it) => ({ name: it.product_name, currency: it.currency, base_unit: products.find((x) => x.id === it.product_id).base_unit, qty_base: 0, total: 0 }), (g, it) => { g.qty_base += baseQty(it); g.total += it.line_total; }),
      };
    }],
    [/^\/api\/reports\/sales$/, (m, q) => {
      const rows = issued().filter((i) => inRange(q, i));
      return {
        totals: group(rows, (i) => i.currency, (i) => ({ currency: i.currency, invoices: 0, gross: 0, discounts: 0, returns: 0, net: 0 }),
          (g, i) => { const d = sum(i.items, (x) => x.discount_amount); g.invoices++; g.gross += i.total + d; g.discounts += d; g.returns += i.returned_total; g.net += i.total - i.returned_total; }),
        by_rep: group(rows, (i) => `${i.rep_id}${i.currency}`, (i) => ({ full_name: i.rep_name, currency: i.currency, invoices: 0, net: 0 }), (g, i) => { g.invoices++; g.net += i.total - i.returned_total; }),
        by_product: group(rows.flatMap((i) => i.items.map((it) => ({ ...it, currency: i.currency }))), (it) => `${it.product_id}${it.currency}`,
          (it) => ({ name: it.product_name, currency: it.currency, base_unit: products.find((x) => x.id === it.product_id).base_unit, qty_base: 0, net: 0 }), (g, it) => { g.qty_base += baseQty(it); g.net += it.line_total; }),
      };
    }],
    [/^\/api\/reports\/collections$/, (m, q) => {
      const rows = payments.filter((p) => !p.voided_at && inRange(q, p));
      return {
        totals: group(rows, (p) => `${p.method}${p.currency}`, (p) => ({ currency: p.currency, method: p.method, payments: 0, amount: 0 }), (g, p) => { g.payments++; g.amount += p.amount; }),
        by_user: group(rows.filter((p) => p.collected_by), (p) => `${p.collected_by}${p.currency}`, (p) => ({ full_name: p.collected_by_name, currency: p.currency, payments: 0, amount: 0 }), (g, p) => { g.payments++; g.amount += p.amount; }),
      };
    }],
    [/^\/api\/reports\/debts$/, () => ({ rate: RATE, debts: customers.map((c) => ({ c, o: outstanding(c.id) })).filter(({ o }) => o.USD > 0 || o.SYP > 0).map(({ c, o }) => {
      const net = Math.round(o.USD + o.SYP / RATE); const old = Math.max(0, ...allDocs().filter((i) => i.customer_id === c.id && i.status === 'issued' && left(i) > 0).map((i) => i.age));
      return { shop_name: c.shop_name, rep_name: c.rep_name, usd: o.USD, syp: o.SYP, net_usd: net, credit_limit_usd: c.credit_limit_usd, oldest_days: old, over_limit: net > c.credit_limit_usd };
    }).sort((a, b) => b.net_usd - a.net_usd) })],
    [/^\/api\/dashboard$/, () => dashboard()],
    [/^\/api\/stock\/movements$/, (m, q) => ({ movements: (movements.get(+q.get('warehouse_id')) || []).slice(0, +q.get('limit') || 50) })],
    [/^\/api\/stock$/, (m, q) => { const id = +q.get('warehouse_id'); return { warehouse: warehouses.find((w) => w.id === id), stock: stockCache.get(id), quantities_hidden: false }; }],
    [/^\/api\/load-sessions$/, () => ({ sessions: sessions.map(({ items, ...s }) => s).reverse() })],
    [/^\/api\/load-sessions\/(\d+)$/, (m) => { const { items, ...session } = sessions.find((s) => s.id === +m[1]); return { session, items }; }],
    [/^\/api\/variances$/, () => ({ events: varEvents })],
    [/^\/api\/audit$/, (m, q) => ({ entries: audit.filter((e) => e.action.startsWith(q.get('action') || '') && inRange(q, e)).slice(0, +q.get('limit') || 300) })],
    [/^\/api\/org\/tree$/, () => ({
      totals: { customers: customers.length, reps: reps.length, branches: branches.length },
      branches: branches.map((b) => ({ ...b, reps_count: reps.filter((r) => r.branch_id === b.id).length, customers_count: customers.filter((c) => c.branch_id === b.id).length,
        unassigned_count: customers.filter((c) => c.branch_id === b.id && !c.rep_id).length,
        reps: reps.filter((r) => r.branch_id === b.id).map((r) => ({ id: r.id, full_name: r.full_name, is_active: true, customers_count: customers.filter((c) => c.rep_id === r.id).length })) })),
    })],
    [/^\/api\/admin\/alerts$/, () => ({ resets: audit.filter((e) => e.action === 'user.password_reset').map((e) => ({ created_at: e.created_at, by_name: e.user_name, target_name: uname(users.find((u) => u.username === e.target_username)?.id), target_username: e.target_username })), rejected_rates: 1 })],
    [/^\/api\/admin\/backups\/download$/, () => { throw err(403, 'تنزيل النسخ الاحتياطية غير متاح في نسخة العرض.'); }],
    [/^\/api\/admin\/backups$/, () => ({ backups, newest: backups[0].modified,
      info: { count: backups.length, total_size: sum(backups, (b) => b.size), db_size: 1310720, disk: { free: 42e9, total: 120e9 }, next_expected: new Date(NOW + 20 * 3600e3).toISOString(),
        last_download: null, schedule: 'يومياً الساعة 03:00', retention: 'آخر 14 نسخة', folder: 'data/backups' } })],
  ];

  let loggedIn = true;
  function handle(method, rawUrl) {
    const u = new URL(rawUrl, 'http://demo.local'); const path = u.pathname;
    if (path === '/api/logout') { loggedIn = false; return { ok: true }; }
    if (path === '/api/login') { loggedIn = true; return { user: me }; }
    if (!loggedIn) throw err(401, 'انتهت الجلسة، سجّل الدخول من جديد');
    if (method !== 'GET') throw err(403, DENY);
    for (const [re, fn] of ROUTES) { const m = path.match(re); if (m) return fn(m, u.searchParams); }
    throw err(404, 'غير موجود');
  }

  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith('/api/')) { if (realFetch) return realFetch(input, init); throw new TypeError('blocked'); }
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    try { return json(200, handle((init.method || 'GET').toUpperCase(), url)); } catch (e) {
      if (e.status) return json(e.status, { error: e.message });
      console.error(e); return json(500, { error: 'خطأ في بيانات العرض' });
    }
  };

  // ---------- شريط العرض + تعبئة شاشة الدخول ----------
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div'); bar.className = 'demo-banner'; bar.setAttribute('role', 'note');
    const a = document.createElement('a'); a.href = '../index.html#erp-designs'; a.textContent = 'العودة إلى البورتفوليو';
    bar.append('نسخة عرض للتصفح فقط ببيانات تجريبية: لا يُحفظ أو يُعدَّل أي شيء. ', a);
    document.body.insertBefore(bar, document.body.firstChild);
    new MutationObserver(() => {
      const user = document.querySelector('input[name=username]'); const pass = document.querySelector('input[name=password]');
      if (user && !user.value) user.value = 'admin.demo';
      if (pass && !pass.value) pass.value = 'demo';
    }).observe(document.getElementById('app'), { childList: true, subtree: true });
  });
})();
