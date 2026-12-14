// المنتجات ونشرات الأسعار
import { h, api, field, flash, run, state, statusBadge, card, table, can, num, toMinor, money, unitLabel, fmtQty } from '../lib.js';
import { readCsvFile, toObjects, numberOrNull, downloadCsv } from '../csv.js';

// ---------- أعمدة ملف المنتجات ----------
const PRODUCT_COLUMNS = {
  name: { aliases: ['الاسم', 'اسم المادة', 'المادة', 'اسم المنتج', 'name'], required: true },
  base_unit: { aliases: ['الوحدة الأساسية', 'الوحدة', 'base_unit', 'unit'], required: true },
  category: { aliases: ['التصنيف', 'الفئة', 'category'] },
  external_code: { aliases: ['رمز الأمين', 'رمز المادة', 'الرمز', 'code', 'external_code'] },
  sku: { aliases: ['الباركود', 'sku'] },
  unit2_name: { aliases: ['الوحدة الثانية', 'unit2'] },
  unit2_factor: { aliases: ['معامل الوحدة الثانية', 'عدد الأساسية بالثانية', 'factor2'] },
};

function productsFromFile(rows) {
  return toObjects(rows, PRODUCT_COLUMNS).map((o) => {
    const factor = numberOrNull(o.unit2_factor);
    const row = { name: o.name, base_unit: o.base_unit, category: o.category, external_code: o.external_code, sku: o.sku };
    if (o.unit2_name) row.extra_units = [{ name: o.unit2_name, factor_to_base: factor === null ? 0 : factor }];
    return row;
  });
}

// بطاقة استيراد عامة: اختيار ملف ← معاينة ← رفع
export function importCard({ title, hint, templateName, templateRows, parse, send, extra }) {
  let rows = null;
  const info = h('p', { class: 'muted' }, 'لم يُختر ملف بعد');
  const btn = h('button', { class: 'primary', type: 'button', disabled: true }, 'رفع الملف');
  const file = h('input', { type: 'file', accept: '.csv,.txt,text/csv' });

  file.addEventListener('change', async () => {
    rows = null;
    btn.disabled = true;
    if (!file.files[0]) return;
    try {
      rows = parse(await readCsvFile(file.files[0]));
      info.textContent = `تمت قراءة ${rows.length} صف. راجع الأمثلة ثم اضغط «رفع الملف»: ${rows.slice(0, 2).map((r) => r.name || r.shop_name).join('، ')}…`;
      btn.disabled = false;
    } catch (err) {
      rows = null;
      info.textContent = '';
      flash(err.message);
    }
  });

  btn.addEventListener('click', () => {
    if (!rows) return;
    run(() => send(rows), {
      okMessage: (r) => `تم الاستيراد: ${r.created} جديد، ${r.updated} محدَّث`,
    });
  });

  return card(title,
    h('p', { class: 'muted' }, hint),
    h('div', { class: 'row' },
      h('button', { class: 'secondary', type: 'button', onclick: () => downloadCsv(templateName, templateRows) }, 'تنزيل ملف نموذجي'),
      extra, file, btn),
    info);
}

// ---------- تعديل منتج: بياناته + أسعاره بكل النشرات ----------
async function editProductCard(p, categories) {
  const { price_lists: lists } = await api('GET', '/api/price-lists');
  const priceRows = await Promise.all(lists.map(async (l) => ({ list: l, prices: (await api('GET', `/api/price-lists/${l.id}/prices`)).prices.filter((x) => x.product_id === p.id) })));

  const name = h('input', { value: p.name, required: true, maxlength: 150 });
  const code = h('input', { value: p.external_code || '' });
  const sku = h('input', { value: p.sku || '' });
  const cat = h('select', {}, h('option', { value: '' }, '— بدون —'), categories.map((c) => h('option', { value: c.id, selected: c.id === p.category_id }, c.name)));

  // خلايا الأسعار: نشرة × وحدة × عملة. الخلية الفارغة بلا سعر سابق تُتجاهل.
  const cells = [];
  const body = [];
  for (const { list, prices } of priceRows) {
    for (const u of p.units) {
      const row = [h('td', {}, list.is_active ? list.name : `${list.name} (معطّلة)`), h('td', {}, unitLabel(u, p.base_unit))];
      for (const cur of ['USD', 'SYP']) {
        const old = prices.find((x) => x.unit_id === u.id && x.currency === cur);
        const input = h('input', { type: 'text', inputmode: 'decimal', value: old ? String(old.price / 100) : '', placeholder: '—', class: 'price-input' });
        cells.push({ list, unit: u, cur, old: old ? old.price : null, input });
        row.push(h('td', {}, input));
      }
      body.push(h('tr', {}, row));
    }
  }

  const savePrices = () => {
    const changes = [];
    for (const c of cells) {
      const raw = c.input.value.trim();
      if (raw === '') continue; // لا نحذف أسعاراً من هنا
      const minor = toMinor(raw);
      if (!Number.isFinite(minor) || minor < 0) throw new Error(`سعر غير صالح بنشرة «${c.list.name}»`);
      if (minor !== c.old) changes.push({ ...c, minor });
    }
    if (!changes.length) throw new Error('لم تغيّر أي سعر');
    const summary = changes.map((c) => `${c.list.name} / ${unitLabel(c.unit, p.base_unit)}: ${c.old === null ? 'جديد' : money(c.old, c.cur)} ← ${money(c.minor, c.cur)}`).join('\n');
    if (!confirm(`تأكيد تغيير الأسعار؟ (الفواتير السابقة لا تتأثر)\n\n${summary}`)) return null;
    // الدولار أولاً: الخادم يتحقق أن سعر الليرة منطقي مقارنةً بسعر الدولار
    changes.sort((a, b) => (a.cur === 'USD' ? -1 : 1) - (b.cur === 'USD' ? -1 : 1));
    return changes;
  };

  return card(`تعديل: ${p.name}`,
    h('form', {
      class: 'grid',
      onsubmit: (e) => {
        e.preventDefault();
        run(() => api('PATCH', `/api/products/${p.id}`, {
          name: name.value, external_code: code.value || null, sku: sku.value || null, category_id: cat.value ? Number(cat.value) : null,
        }), { okMessage: 'تم حفظ بيانات المنتج' });
      },
    },
      field('اسم المنتج', name), field('رمز الأمين', code), field('الباركود', sku), field('التصنيف', cat),
      h('button', { class: 'primary', type: 'submit' }, 'حفظ البيانات')),
    h('h4', {}, 'الأسعار'),
    h('p', { class: 'muted' }, 'غيّر السعر داخل الخانة ثم «حفظ الأسعار». السعر القديم يبقى بالتاريخ والفواتير السابقة لا تتأثر. إن غيّرت الدولار حدّث الليرة أيضاً. الخانة الفارغة تعني لا سعر لهذه النشرة (أضفه من تبويب نشرات الأسعار). الوحدة الأساسية ومعاملات الوحدات لا تُعدَّل هنا لأنها مرتبطة بالمخزون.'),
    body.length
      ? table(['النشرة', 'الوحدة', 'سعر الدولار ($)', 'سعر الليرة (ل.س)'], body)
      : h('p', { class: 'muted' }, 'لا توجد نشرات أسعار بعد.'),
    h('div', { class: 'row' },
      body.length && h('button', {
        class: 'primary', type: 'button',
        onclick: () => run(async () => {
          const changes = savePrices();
          if (!changes) return;
          for (const c of changes) {
            await api('PUT', `/api/price-lists/${c.list.id}/prices`, { product_id: p.id, unit_id: c.unit.id, currency: c.cur, price: c.minor });
          }
        }, { okMessage: 'تم حفظ الأسعار' }),
      }, 'حفظ الأسعار'),
      h('button', { class: 'secondary', type: 'button', onclick: () => { editingProduct = null; state.refresh(); } }, 'إغلاق')));
}

// ---------- المنتجات ----------
let productSearch = '';
let editingProduct = null; // المنتج المفتوح للتعديل

export async function viewProducts(main, { me }) {
  const [{ products }, { categories }] = await Promise.all([api('GET', '/api/products'), api('GET', '/api/categories')]);
  const writer = can.editCatalog(me.role);

  const tbody = h('tbody');
  const draw = () => {
    const q = productSearch.trim().toLowerCase();
    const shown = products.filter((p) => !q || [p.name, p.external_code, p.sku].some((v) => (v || '').toLowerCase().includes(q)));
    tbody.replaceChildren(...shown.map((p) =>
      h('tr', {},
        h('td', {}, p.name),
        h('td', {}, p.external_code || '—'),
        h('td', {}, p.category_name || '—'),
        h('td', {}, p.units.map((u) => unitLabel(u, p.base_unit)).join('، ')),
        h('td', {}, statusBadge(p.is_active)),
        writer && h('td', {},
          h('button', { class: 'link', onclick: () => { editingProduct = p.id; state.refresh(); } }, 'تعديل'), ' ',
          h('button', {
            class: 'link',
            title: p.is_active ? 'يخفيه من الفواتير الجديدة ولا يحذف شيئاً' : 'يرجعه للفواتير',
            onclick: () => run(() => api('PATCH', `/api/products/${p.id}`, { is_active: !p.is_active })),
          }, p.is_active ? 'تعطيل' : 'تفعيل')))));
    count.textContent = `${shown.length} من ${products.length}`;
  };

  const search = h('input', { type: 'search', placeholder: 'بحث بالاسم أو الرمز…', value: productSearch });
  search.addEventListener('input', () => { productSearch = search.value; draw(); });
  const count = h('span', { class: 'muted' });

  main.append(card('المنتجات',
    h('div', { class: 'row' }, search, count),
    products.length
      ? h('table', {},
        h('thead', {}, h('tr', {}, ['المنتج', 'رمز الأمين', 'التصنيف', 'الوحدات', 'الحالة', writer && 'إجراءات'].filter(Boolean).map((t) => h('th', {}, t)))),
        tbody)
      : h('p', { class: 'muted' }, 'لا توجد منتجات بعد.')));
  draw();

  if (!writer) return;

  const editing = products.find((x) => x.id === editingProduct);
  if (editing) main.append(await editProductCard(editing, categories));

  // إضافة منتج
  const name = h('input', { required: true });
  const baseUnit = h('input', { required: true, placeholder: 'قطعة / كغ / علبة', list: 'unit-suggestions' });
  const units = h('datalist', { id: 'unit-suggestions' }, ['قطعة', 'كغ', 'علبة', 'كيس', 'ليتر'].map((u) => h('option', { value: u })));
  const category = h('select', {}, h('option', { value: '' }, '— بدون —'), categories.map((c) => h('option', { value: c.id }, c.name)));
  const newCategory = h('input', { placeholder: 'أو اكتب تصنيفاً جديداً' });
  const code = h('input', { placeholder: 'اختياري' });
  const u2name = h('input', { placeholder: 'مثلاً: كرتونة' });
  const u2factor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'مثلاً: 24' });

  main.append(card('إضافة منتج',
    units,
    h('form', {
      class: 'grid',
      onsubmit: (e) => {
        e.preventDefault();
        run(async () => {
          let categoryId = category.value ? Number(category.value) : undefined;
          if (newCategory.value.trim()) categoryId = (await api('POST', '/api/categories', { name: newCategory.value })).id;
          const body = { name: name.value, base_unit: baseUnit.value, category_id: categoryId, external_code: code.value || undefined };
          if (u2name.value.trim()) {
            const f = num(u2factor.value);
            if (!(f > 0)) throw new Error('اكتب كم وحدة أساسية بالوحدة الثانية (رقم أكبر من صفر)');
            body.units = [{ name: u2name.value, factor_to_base: f }];
          }
          return api('POST', '/api/products', body);
        }, { okMessage: 'تمت إضافة المنتج' });
      },
    },
      field('اسم المنتج', name),
      field('الوحدة الأساسية (الأصغر)', baseUnit),
      field('التصنيف', category), field('تصنيف جديد', newCategory),
      field('رمز الأمين', code),
      field('وحدة ثانية (اختياري)', u2name),
      field('تحتوي كم وحدة أساسية؟', u2factor),
      h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));

  main.append(importCard({
    title: 'استيراد منتجات من ملف',
    hint: 'احفظ ملف Excel بصيغة CSV (حفظ باسم ← CSV). الأعمدة المطلوبة: الاسم، الوحدة الأساسية. إعادة رفع نفس الملف تحدّث المنتجات ولا تكرّرها.',
    templateName: 'نموذج-المنتجات.csv',
    templateRows: [
      ['الاسم', 'الوحدة الأساسية', 'التصنيف', 'رمز الأمين', 'الباركود', 'الوحدة الثانية', 'معامل الوحدة الثانية'],
      ['مرتديلا سابينا 180غ', 'قطعة', 'لحوم', '044', '', 'كرتونة', '24'],
      ['زعتر معجنات 5 كغ', 'كيس', 'توابل', '02701', '', '', ''],
    ],
    parse: productsFromFile,
    send: (rows) => api('POST', '/api/products/import', { rows }),
  }));
}

// ---------- نشرات الأسعار ----------
let selectedList = null;

export async function viewPrices(main, { me }) {
  const [{ price_lists: lists }, { products }] = await Promise.all([api('GET', '/api/price-lists'), api('GET', '/api/products?active=1')]);
  const writer = can.editCatalog(me.role);
  if (!lists.some((l) => l.id === selectedList)) selectedList = lists[0]?.id ?? null;

  const picker = h('select', { onchange: (e) => { selectedList = Number(e.target.value); state.refresh(); } },
    lists.map((l) => h('option', { value: l.id, selected: l.id === selectedList }, l.is_active ? l.name : `${l.name} (معطّلة)`)));

  const newName = h('input', { placeholder: 'اسم نشرة جديدة، مثلاً: نشرة الجملة' });
  main.append(card('نشرات الأسعار',
    h('p', { class: 'muted' }, 'النشرة = قائمة أسعار المواد لمجموعة عملاء (جملة، مفرق، طرطوس…). كل عميل يُربط بنشرة، وأسعار فاتورته تُؤخذ منها. أما سعر صرف الدولار اليومي فيُحدَّد من تبويب «الصرف والخصومات» وهو منفصل عن النشرات.'),
    h('div', { class: 'row' },
      lists.length ? field('النشرة', picker) : h('p', { class: 'muted' }, 'لا توجد نشرات بعد.'),
      writer && h('form', {
        class: 'row',
        onsubmit: (e) => {
          e.preventDefault();
          run(async () => { selectedList = (await api('POST', '/api/price-lists', { name: newName.value })).id; }, { okMessage: 'تمت إضافة النشرة' });
        },
      }, newName, h('button', { class: 'primary', type: 'submit' }, 'إنشاء')))));

  if (selectedList == null) return;
  const current = lists.find((l) => l.id === selectedList);
  if (writer && current) {
    const rename = h('input', { value: current.name, maxlength: 80, required: true });
    main.append(card(`إعدادات النشرة: ${current.name}`,
      h('form', {
        class: 'row',
        onsubmit: (e) => {
          e.preventDefault();
          run(() => api('PATCH', `/api/price-lists/${current.id}`, { name: rename.value }), { okMessage: 'تم تغيير اسم النشرة' });
        },
      }, field('الاسم', rename), h('button', { class: 'primary', type: 'submit' }, 'حفظ الاسم'),
      h('button', {
        type: 'button', class: 'secondary',
        onclick: () => run(() => api('PATCH', `/api/price-lists/${current.id}`, { is_active: !current.is_active }), { okMessage: current.is_active ? 'تم تعطيل النشرة' : 'تم تفعيل النشرة' }),
      }, current.is_active ? 'تعطيل النشرة' : 'تفعيل النشرة'))));
  }
  const { prices } = await api('GET', `/api/price-lists/${selectedList}/prices`);

  main.append(card('الأسعار الحالية',
    table(['المنتج', 'الوحدة', 'السعر', 'منذ'],
      prices.map((p) => h('tr', {}, h('td', {}, p.product_name), h('td', {}, p.unit_name), h('td', {}, money(p.price, p.currency)), h('td', {}, p.valid_from))),
      { empty: 'لا توجد أسعار بهذه النشرة بعد.' })));

  if (!writer) return;

  const product = h('select', { required: true }, h('option', { value: '' }, '— اختر المنتج —'), products.map((p) => h('option', { value: p.id }, p.name)));
  const unit = h('select', { required: true });
  const currency = h('select', {}, h('option', { value: 'USD' }, 'دولار ($)'), h('option', { value: 'SYP' }, 'ليرة سورية (ل.س)'));
  const price = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: 'مثلاً: 12.50' });
  product.addEventListener('change', () => {
    const p = products.find((x) => x.id === Number(product.value));
    unit.replaceChildren(...(p ? p.units.map((u) => h('option', { value: u.id }, unitLabel(u, p.base_unit))) : []));
  });

  main.append(card('تحديد سعر',
    h('p', { class: 'muted' }, 'عند تغيير سعر موجود يبقى القديم بالتاريخ، والفواتير السابقة لا تتأثر.'),
    h('form', {
      class: 'grid',
      onsubmit: (e) => {
        e.preventDefault();
        const minor = toMinor(price.value);
        if (!Number.isFinite(minor) || minor < 0) return flash('السعر غير صالح');
        run(() => api('PUT', `/api/price-lists/${selectedList}/prices`, {
          product_id: Number(product.value), unit_id: Number(unit.value), currency: currency.value, price: minor,
        }), { okMessage: `تم حفظ السعر (${fmtQty(minor / 100)})` });
      },
    },
      field('المنتج', product), field('الوحدة', unit), field('العملة', currency), field('السعر', price),
      h('button', { class: 'primary', type: 'submit' }, 'حفظ'))));
}
