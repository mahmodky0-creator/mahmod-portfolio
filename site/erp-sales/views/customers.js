// العملاء (أصحاب المحلات)
import { h, api, field, flash, run, state, statusBadge, card, table, can, toMinor, money, emptyNotice } from '../lib.js';
import { numberOrNull, toObjects } from '../csv.js';
import { importCard } from './catalog.js';

const CUSTOMER_COLUMNS = {
  shop_name: { aliases: ['اسم المحل', 'المحل', 'اسم العميل', 'العميل', 'الاسم', 'shop_name'], required: true },
  owner_name: { aliases: ['المالك', 'اسم المالك', 'owner_name'] },
  phone: { aliases: ['الهاتف', 'الموبايل', 'phone'] },
  address: { aliases: ['العنوان', 'address'] },
  external_code: { aliases: ['رمز الأمين', 'رمز العميل', 'الرمز', 'external_code'] },
  rep_username: { aliases: ['المندوب', 'اسم دخول المندوب', 'rep'] },
  price_list: { aliases: ['النشرة', 'price_list'] },
  credit: { aliases: ['سقف الدين', 'سقف الدين بالدولار', 'credit'] },
};


function customersFromFile(rows) {
  return toObjects(rows, CUSTOMER_COLUMNS).map((o) => {
    const credit = numberOrNull(o.credit);
    return {
      shop_name: o.shop_name, owner_name: o.owner_name, phone: o.phone, address: o.address,
      external_code: o.external_code, rep_username: o.rep_username, price_list: o.price_list,
      credit_limit_usd: credit === null ? undefined : Math.round(credit * 100), // الدولار → الجزء من مئة (فارغ = لا يتغير)
    };
  });
}

let search = '';
let editingId = null;
let importBranch = null;

export async function viewCustomers(main, { me }) {
  const isRep = me.role === 'rep';
  const manager = can.manageCustomers(me.role);
  const isAdmin = me.role === 'admin';

  const [{ customers }, { price_lists: lists }, { branches }, { warehouses }] = await Promise.all([
    api('GET', '/api/customers'),
    api('GET', '/api/price-lists'),
    api('GET', '/api/branches'),
    // المندوبون يُستخرجون من مستودعات السيارات (متاحة لكل الأدوار المناسبة)
    manager ? api('GET', '/api/warehouses') : Promise.resolve({ warehouses: [] }),
  ]);
  const reps = warehouses.filter((w) => w.type === 'van' && w.rep_id && w.is_active);

  // ----- القائمة -----
  const tbody = h('tbody');
  const count = h('span', { class: 'muted' });
  const draw = () => {
    const q = search.trim().toLowerCase();
    const shown = customers.filter((c) => !q || [c.shop_name, c.owner_name, c.phone, c.external_code].some((v) => (v || '').toLowerCase().includes(q)));
    tbody.replaceChildren(...shown.map((c) =>
      h('tr', {},
        h('td', {}, c.shop_name),
        h('td', {}, c.owner_name || '—'),
        h('td', {}, c.phone || '—'),
        isAdmin && h('td', {}, c.branch_name),
        !isRep && h('td', {}, c.rep_name || '—'),
        !isRep && h('td', {}, c.price_list_name || (c.is_active ? h('span', { class: 'neg', title: 'لا يمكن إصدار فاتورة له قبل ربطه بنشرة' }, 'بدون نشرة ⚠') : '—')),
        manager && h('td', {}, money(c.credit_limit_usd, 'USD')),
        h('td', {}, statusBadge(c.is_active)),
        h('td', {}, h('button', { class: 'link', onclick: () => { editingId = c.id; state.refresh(); } }, 'تعديل')))));
    count.textContent = `${shown.length} من ${customers.length}`;
  };
  const searchBox = h('input', { type: 'search', placeholder: 'بحث بالاسم أو الهاتف أو الرمز…', value: search });
  searchBox.addEventListener('input', () => { search = searchBox.value; draw(); });

  const headers = ['المحل', 'المالك', 'الهاتف', isAdmin && 'الفرع', !isRep && 'المندوب', !isRep && 'النشرة', manager && 'سقف الدين', 'الحالة', ''].filter((x) => x !== false);
  main.append(card(isRep ? 'عملائي' : 'العملاء',
    h('div', { class: 'row' }, searchBox, count),
    customers.length
      ? h('table', {}, h('thead', {}, h('tr', {}, headers.map((t) => h('th', {}, t)))), tbody)
      : h('p', { class: 'muted' }, 'لا يوجد عملاء بعد.')));
  draw();

  // ----- التعديل -----
  const editing = customers.find((c) => c.id === editingId);
  if (editing) {
    const f = {
      shop_name: h('input', { value: editing.shop_name, required: true }),
      owner_name: h('input', { value: editing.owner_name || '' }),
      phone: h('input', { value: editing.phone || '' }),
      address: h('input', { value: editing.address || '' }),
    };
    const repSel = h('select', {}, h('option', { value: '' }, '— بدون —'),
      reps.filter((r) => r.branch_id === editing.branch_id).map((r) => h('option', { value: r.rep_id, selected: r.rep_id === editing.rep_id }, r.rep_name)));
    const listSel = h('select', {}, h('option', { value: '' }, '— بدون —'),
      lists.filter((l) => l.is_active).map((l) => h('option', { value: l.id, selected: l.id === editing.price_list_id }, l.name)));
    const credit = h('input', { type: 'text', inputmode: 'decimal', value: String(editing.credit_limit_usd / 100) });
    const code = h('input', { value: editing.external_code || '' });
    const active = h('select', {}, h('option', { value: '1', selected: editing.is_active }, 'فعّال'), h('option', { value: '0', selected: !editing.is_active }, 'معطّل'));

    main.append(card(`تعديل: ${editing.shop_name}`,
      h('form', {
        class: 'grid',
        onsubmit: (e) => {
          e.preventDefault();
          const body = { shop_name: f.shop_name.value, owner_name: f.owner_name.value || null, phone: f.phone.value || null, address: f.address.value || null };
          if (manager) {
            const c = toMinor(credit.value);
            if (!Number.isFinite(c) || c < 0) return flash('سقف الدين غير صالح: اكتب رقماً فقط، مثل 500');
            Object.assign(body, {
              rep_id: repSel.value ? Number(repSel.value) : null,
              price_list_id: listSel.value ? Number(listSel.value) : null,
              credit_limit_usd: c, external_code: code.value || null, is_active: active.value === '1',
            });
          }
          run(async () => { await api('PATCH', `/api/customers/${editing.id}`, body); editingId = null; }, { okMessage: 'تم حفظ التعديل' });
        },
      },
        field('اسم المحل', f.shop_name), field('المالك', f.owner_name), field('الهاتف', f.phone), field('العنوان', f.address),
        manager && [field('المندوب', repSel), field('النشرة', listSel), field('سقف الدين ($)', credit), field('رمز الأمين', code), field('الحالة', active)],
        h('button', { class: 'primary', type: 'submit' }, 'حفظ'),
        h('button', { class: 'secondary', type: 'button', onclick: () => { editingId = null; state.refresh(); } }, 'إلغاء'))));
  }

  // ----- الإضافة -----
  if (can.addCustomer(me.role)) {
    const shop = h('input', { required: true });
    const owner = h('input', {});
    const phone = h('input', {});
    const address = h('input', {});
    const activeBranches = branches.filter((b) => b.is_active);
    const branchSel = isAdmin ? h('select', { required: true }, h('option', { value: '' }, '— اختر الفرع —'), activeBranches.map((b) => h('option', { value: b.id }, b.name))) : null;
    const repSel = manager ? h('select', {}, h('option', { value: '' }, '— بدون —'), reps.map((r) => h('option', { value: r.rep_id, 'data-branch': r.branch_id }, `${r.rep_name}${isAdmin ? ` (${r.branch_name})` : ''}`))) : null;
    const listSel = manager ? h('select', {}, h('option', { value: '' }, '— بدون —'), lists.filter((l) => l.is_active).map((l) => h('option', { value: l.id }, l.name))) : null;
    const credit = manager ? h('input', { type: 'text', inputmode: 'decimal', placeholder: '0 = بدون دين' }) : null;
    const code = manager ? h('input', {}) : null;

    main.append(card('إضافة عميل',
      isAdmin && !activeBranches.length
        ? emptyNotice(branches.length ? 'كل الفروع معطّلة، فعّل فرعاً أو أنشئ فرعاً جديداً قبل إضافة عميل.' : 'لا يوجد أي فرع بعد. أنشئ فرعاً أولاً (مثل «فرع طرطوس») ثم ارجع لإضافة العميل.', 'branches', 'الذهاب إلى الفروع') : null,
      isRep ? h('p', { class: 'muted' }, 'العميل الجديد يُسجَّل باسمك. النشرة وسقف الدين تحددها الإدارة.') : null,
      h('form', {
        class: 'grid',
        onsubmit: (e) => {
          e.preventDefault();
          const body = { shop_name: shop.value, owner_name: owner.value || undefined, phone: phone.value || undefined, address: address.value || undefined };
          if (isAdmin) {
            if (!branchSel.value) return flash('اختر الفرع أولاً' + (activeBranches.length ? '' : ' (لا يوجد فرع فعّال، أنشئ فرعاً من تبويب الفروع)'));
            body.branch_id = Number(branchSel.value);
          }
          if (manager) {
            const c = credit.value.trim() ? toMinor(credit.value) : 0;
            if (!Number.isFinite(c) || c < 0) return flash('سقف الدين غير صالح: اكتب رقماً فقط، مثل 500');
            Object.assign(body, { rep_id: repSel.value ? Number(repSel.value) : undefined, price_list_id: listSel.value ? Number(listSel.value) : undefined, credit_limit_usd: c, external_code: code.value || undefined });
          }
          run(() => api('POST', '/api/customers', body), { okMessage: 'تمت إضافة العميل' });
        },
      },
        field('اسم المحل', shop), field('المالك', owner), field('الهاتف', phone), field('العنوان', address),
        isAdmin && field('الفرع', branchSel),
        manager && [field('المندوب', repSel), field('النشرة', listSel), field('سقف الدين ($)', credit), field('رمز الأمين', code)],
        h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));
  }

  // ----- الاستيراد -----
  if (manager) {
    if (!branches.some((b) => b.id === importBranch)) importBranch = branches[0]?.id ?? null;
    const branchPick = isAdmin
      ? h('label', {}, 'الفرع', h('select', { onchange: (e) => { importBranch = Number(e.target.value); } },
        branches.filter((b) => b.is_active).map((b) => h('option', { value: b.id, selected: b.id === importBranch }, b.name))))
      : null;
    main.append(importCard({
      title: 'استيراد عملاء من ملف',
      hint: 'العمود المطلوب: اسم المحل. «المندوب» = اسم دخول المندوب، و«النشرة» = اسم نشرة موجودة، و«سقف الدين» بالدولار. إعادة رفع نفس الملف تحدّث العملاء (بحسب رمز الأمين) ولا تكرّرهم. الخانة الفارغة (أو غياب العمود) لا تغيّر القيمة الحالية.',
      templateName: 'نموذج-العملاء.csv',
      templateRows: [
        ['اسم المحل', 'المالك', 'الهاتف', 'العنوان', 'رمز الأمين', 'المندوب', 'النشرة', 'سقف الدين'],
        ['سوبرماركت النور', 'وسام', '0933000000', 'دمشق - المزة', '12128248', 'ahmad.s', 'نشرة الجملة', '1000'],
      ],
      parse: customersFromFile,
      send: (rows) => api('POST', '/api/customers/import', { rows, ...(isAdmin ? { branch_id: importBranch } : {}) }),
      extra: branchPick,
    }));
  }
}
