// المخزون والتحميل اليومي
import {
  h, api, field, flash, run, state, card, table, can, itemsEditor, qtyText, fmtQty, fmtTime, num,
  MOVEMENT_LABELS, unitLabel,
} from '../lib.js';

const warehouseLabel = (w, showBranch) =>
  w.type === 'branch'
    ? `مستودع الفرع${showBranch ? ` — ${w.branch_name}` : ''}`
    : `سيارة ${w.rep_name || ''}${showBranch ? ` — ${w.branch_name}` : ''}`;

// =====================================================
//                      المخزون
// =====================================================
let selectedWh = null;

export async function viewStock(main, { me }) {
  const [{ warehouses }, { products }] = await Promise.all([api('GET', '/api/warehouses'), api('GET', '/api/products')]);
  if (!warehouses.length) return main.append(card('المخزون', h('p', { class: 'muted' }, 'لا توجد مستودعات.')));
  if (!warehouses.some((w) => w.id === selectedWh)) {
    selectedWh = (warehouses.find((w) => w.type === 'branch') || warehouses[0]).id;
  }
  const showBranch = me.role === 'admin';
  const byId = new Map(products.map((p) => [p.id, p]));

  const { warehouse, stock, quantities_hidden: hidden } = await api('GET', `/api/stock?warehouse_id=${selectedWh}`);
  // سجل الحركات يكشف الكميات: لا يُطلب إن كانت الكميات مخفية عن هذا المستخدم
  const movements = hidden ? null : (await api('GET', `/api/stock/movements?warehouse_id=${selectedWh}&limit=50`)).movements;

  const picker = h('select', { onchange: (e) => { selectedWh = Number(e.target.value); state.refresh(); } },
    warehouses.map((w) => h('option', { value: w.id, selected: w.id === selectedWh }, warehouseLabel(w, showBranch))));

  main.append(card('المخزون',
    warehouses.length > 1 ? h('div', { class: 'row' }, field('المستودع', picker)) : h('p', { class: 'muted' }, warehouseLabel(warehouse, showBranch)),
    hidden ? h('p', { class: 'muted' }, 'للحفاظ على دقة الجرد، تظهر المواد المتوفرة بدون كميات.') : null,
    hidden
      ? table(['المادة', 'الحالة'],
        stock.map((s) => h('tr', {}, h('td', {}, s.name), h('td', {}, h('span', { class: 'badge ok' }, 'متوفر')))),
        { empty: 'لا توجد مواد بالسيارة.' })
      : table(['المادة', 'الكمية'],
        stock.map((s) => h('tr', {}, h('td', {}, s.name), h('td', {}, qtyText(s.qty_base, s.base_unit, byId.get(s.product_id)?.units)))),
        { empty: 'المستودع فارغ.' })));

  // ----- عمليات المخزون (للأمين والمدير) -----
  // أمين المخزن لا يعدّل مخزون السيارات (الخادم يرفض أيضاً)
  if (can.stockStaff(me.role) && !(warehouse.type === 'van' && me.role === 'storekeeper')) {
    const actions = [
      ...(warehouse.type === 'branch' ? [['receive', 'إدخال بضاعة (استلام/شراء)']] : []),
      ['adjust', 'تسوية جرد (تحديد الكمية الفعلية)'],
      ['damage', 'تالف / فاقد (إنقاص)'],
    ];
    const actionSel = h('select', {}, actions.map(([k, label]) => h('option', { value: k }, label)));
    const note = h('input', { placeholder: 'ملاحظة / السبب' });
    const holder = h('div');
    let editor;
    const mount = () => {
      const a = actionSel.value;
      editor = itemsEditor(products, { allowZero: a === 'adjust', label: a === 'adjust' ? 'الكمية الفعلية' : 'الكمية' });
      holder.replaceChildren(editor.node);
    };
    actionSel.addEventListener('change', mount);
    mount();

    main.append(card('عملية على هذا المستودع',
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          let items;
          try { items = editor.getItems(); } catch (err) { return flash(err.message); }
          const a = actionSel.value;
          if (a === 'damage' && note.value.trim().length < 2) return flash('اكتب سبب التالف/الفاقد');
          if (a === 'adjust' && !window.confirm('سيُغيَّر المخزون ليطابق الكميات التي كتبتها. متابعة؟')) return;
          run(() => api('POST', `/api/stock/${a}`, { warehouse_id: selectedWh, items, note: note.value || undefined }), {
            okMessage: (r) => (a === 'adjust' ? `تمت التسوية (${r.changes.length} مادة تغيّرت)` : 'تم الحفظ'),
          });
        },
      },
        h('div', { class: 'grid' }, field('نوع العملية', actionSel), field('ملاحظة', note)),
        holder,
        h('button', { class: 'primary', type: 'submit' }, 'تنفيذ'))));
  }

  if (movements) main.append(card('آخر الحركات',
    table(['الوقت', 'الحركة', 'المادة', 'الكمية', 'بواسطة', 'ملاحظة'],
      movements.map((m) => h('tr', {},
        h('td', {}, fmtTime(m.created_at)),
        h('td', {}, MOVEMENT_LABELS[m.type] || m.type),
        h('td', {}, m.product_name),
        h('td', { class: m.qty_base < 0 ? 'neg' : 'pos', dir: 'ltr' }, `${m.qty_base > 0 ? '+' : ''}${fmtQty(m.qty_base)} ${m.base_unit}`),
        h('td', {}, m.user_name || '—'),
        h('td', {}, m.note || '—'))),
      { empty: 'لا توجد حركات بعد.' })));
}

// =====================================================
//          التحميل اليومي والجرد (الجرد الأعمى)
// =====================================================
let openSessionId = null;

const MANAGER_ROLES = ['admin', 'branch_manager'];
const varianceText = (v) => `${v.name}: النظام ${fmtQty(v.expected)} والجرد ${fmtQty(v.counted)} (فرق ${v.variance > 0 ? '+' : ''}${fmtQty(v.variance)})`;
const mismatchText = (m) => `${m.name}: المندوب ادّعى ${fmtQty(m.rep_counted)} والفعلي ${fmtQty(m.verified)}`;

export async function viewLoading(main, { me }) {
  const staff = can.stockStaff(me.role);
  const isRep = me.role === 'rep';
  const isManager = MANAGER_ROLES.includes(me.role);
  const [{ sessions }, { products }, { warehouses }] = await Promise.all([
    api('GET', '/api/load-sessions'), api('GET', '/api/products'), api('GET', '/api/warehouses'),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));

  // المندوب يفتح جلسته المفتوحة تلقائياً
  if (isRep && openSessionId == null) openSessionId = sessions.find((s) => s.status === 'open')?.id ?? null;
  if (openSessionId != null && !sessions.some((s) => s.id === openSessionId)) openSessionId = null;

  const stage = (s) => {
    if (s.status === 'closed') return 'مغلقة';
    if (s.evening_submitted) return 'بانتظار التحقق';
    if (s.morning_confirmed) return 'بعد جرد الصباح';
    return 'بانتظار جرد الصباح';
  };

  main.append(card(isRep ? 'جلستي' : 'جلسات التحميل',
    table(['#', 'المندوب', 'التاريخ', 'المرحلة', ''],
      sessions.map((s) => h('tr', { class: s.id === openSessionId ? 'sel' : '' },
        h('td', {}, String(s.id)),
        h('td', {}, s.rep_name),
        h('td', {}, s.session_date),
        h('td', {}, h('span', { class: s.status === 'open' ? 'badge ok' : 'badge off' }, stage(s))),
        h('td', {}, h('button', { class: 'link', onclick: () => { openSessionId = s.id; state.refresh(); } }, 'فتح')))),
      { empty: isRep ? 'لا توجد جلسة بعد. اطلب من أمين المخزن تحميل سيارتك.' : 'لا توجد جلسات بعد.' })));

  // ----- تفاصيل الجلسة والجرد -----
  if (openSessionId != null) {
    const { session, items } = await api('GET', `/api/load-sessions/${openSessionId}`);
    const open = session.status === 'open';
    const inputs = new Map();

    // ما الذي يستطيع هذا المستخدم فعله الآن؟
    const can_morning = open && (isRep ? !session.morning_confirmed : staff && !session.morning_confirmed);
    const can_evening_rep = open && isRep && session.morning_confirmed && !session.evening_submitted;
    const can_verify = open && staff && session.morning_confirmed;
    const showInputs = can_morning || can_evening_rep || can_verify || (open && isManager);

    const rows = items.map((it) => {
      const p = byId.get(it.product_id);
      const unit = h('select', {}, (p?.units || [{ id: 0, name: it.base_unit, factor_to_base: 1 }]).map((u) => h('option', { value: u.id }, unitLabel(u, it.base_unit))));
      const qty = h('input', { type: 'text', inputmode: 'decimal', size: 7, placeholder: 'الكمية' });
      inputs.set(it.product_id, { unit, qty, name: it.name });
      return h('tr', {},
        h('td', {}, it.name),
        // الأرقام للمدراء فقط (الخادم لا يرسلها لغيرهم أصلاً)
        isManager && h('td', {}, qtyText(it.loaded_qty_base, it.base_unit, p?.units)),
        isManager && h('td', {}, qtyText(it.van_qty, it.base_unit, p?.units)),
        isManager && h('td', {}, it.counted_morning == null ? '—' : fmtQty(it.counted_morning)),
        isManager && h('td', {}, it.rep_counted_evening == null ? '—' : fmtQty(it.rep_counted_evening)),
        isManager && h('td', {}, it.counted_evening == null ? '—' : fmtQty(it.counted_evening)),
        showInputs && h('td', {}, h('div', { class: 'row tight' }, qty, unit)));
    });

    const readCounts = () => {
      const counts = [];
      for (const [productId, { unit, qty, name }] of inputs) {
        const q = num(qty.value);
        if (!Number.isFinite(q) || q < 0) throw new Error(`اكتب الكمية الفعلية للمادة «${name}» (اكتب 0 إن لم يوجد منها شيء)`);
        counts.push({ product_id: productId, unit_id: Number(unit.value), qty: q });
      }
      return counts;
    };
    // ينفّذ إجراء جرد: يقرأ الكميات، يسأل للتأكيد إن لزم، ثم يرسل
    const countAction = (path, { confirm, extra, okMessage }) => () => {
      let counts;
      try { counts = readCounts(); } catch (err) { return flash(err.message); }
      if (confirm && !window.confirm(confirm)) return;
      run(() => api('POST', `/api/load-sessions/${session.id}/${path}`, { counts, ...(extra ? extra() : {}) }), { okMessage });
    };

    const giveBack = h('input', { type: 'checkbox' });
    const noRep = h('input', { type: 'checkbox' });
    const btns = [];

    if (can_morning) {
      btns.push(h('button', {
        class: 'primary', type: 'button',
        onclick: countAction('confirm-morning', {
          confirm: isRep ? 'بعد التسجيل لا يمكنك تعديل الجرد. هل الأرقام صحيحة؟' : null,
          okMessage: (r) => (r.variances?.length
            ? { kind: 'err', message: `سُجّل الجرد وفيه فروقات: ${r.variances.map(varianceText).join(' | ')}` }
            : isRep ? 'تم تسجيل جرد الصباح. بالتوفيق!' : 'تم تسجيل جرد الصباح.'),
        }),
      }, isRep ? 'تسجيل جرد الصباح' : 'تسجيل جرد الصباح نيابة عن المندوب'));
    }
    if (can_evening_rep) {
      btns.push(h('button', {
        class: 'primary', type: 'button',
        onclick: countAction('submit-evening', {
          confirm: 'بعد التسجيل لا يمكنك تعديل الجرد. هل الأرقام صحيحة؟',
          okMessage: 'تم تسجيل جرد المساء. بانتظار تحقق أمين المخزن من السيارة.',
        }),
      }, 'تسجيل جرد المساء'));
    }
    if (can_verify) {
      btns.push(h('button', {
        class: 'danger', type: 'button',
        onclick: countAction('close', {
          confirm: 'سيُغلق الجلسة ويُعتمد هذا الجرد نهائياً. متابعة؟',
          extra: () => ({ return_to_branch: giveBack.checked, without_rep: noRep.checked }),
          okMessage: (r) => (r.variances?.length || r.rep_mismatch?.length
            ? { kind: 'err', message: `أُغلقت الجلسة. ${(r.variances || []).map(varianceText).join(' | ')} ${(r.rep_mismatch || []).map(mismatchText).join(' | ')}` }
            : 'أُغلقت الجلسة وتم اعتماد الجرد.'),
        }),
      }, 'اعتماد الجرد وإغلاق الجلسة'));
    }
    if (open && isManager) {
      btns.push(h('button', {
        class: 'secondary', type: 'button',
        onclick: countAction('spot-check', {
          okMessage: (r) => (r.variances.length
            ? { kind: 'err', message: `جرد مفاجئ، فروقات: ${r.variances.map(varianceText).join(' | ')}` }
            : 'جرد مفاجئ: مطابق للنظام.'),
        }),
      }, 'جرد مفاجئ (بدون إغلاق)'));
    }

    const status = [];
    if (isRep && open && session.evening_submitted) status.push(h('p', { class: 'flash ok' }, 'سجّلت جرد المساء. بانتظار تحقق أمين المخزن من السيارة.'));
    if (isRep && open && session.morning_confirmed && !session.evening_submitted) status.push(h('p', { class: 'muted' }, 'تم تسجيل جرد الصباح ✓. عند انتهاء اليوم اجرد السيارة وسجّل جرد المساء.'));
    if (can_verify && !session.evening_submitted) status.push(h('p', { class: 'muted' }, 'المندوب لم يسجّل جرد المساء بعد.'));
    if (!open) status.push(h('p', { class: 'muted' }, `أُغلقت الجلسة: ${fmtTime(session.closed_at)}`));

    const hint = open && showInputs
      ? (isManager
        ? 'أنت مدير: ترى الأرقام. للتحقق الأعمى اكتب الكميات التي تعدّها فعلياً.'
        : 'اجرد السيارة فعلياً واكتب ما تجده لكل مادة. لا تظهر لك الكميات المتوقعة عمداً، حتى يكون الجرد دقيقاً.')
      : null;

    main.append(card(`جلسة #${session.id} — ${session.rep_name} — ${session.session_date}`,
      status, hint ? h('p', { class: 'muted' }, hint) : null,
      h('table', {},
        h('thead', {}, h('tr', {}, [
          'المادة',
          ...(isManager ? ['المحمَّل اليوم', 'المتوقع بالسيارة', 'جرد الصباح', 'جرد المندوب (مساءً)', 'الجرد المؤكَّد'] : []),
          showInputs && 'الكمية الفعلية',
        ].filter(Boolean).map((t) => h('th', {}, t)))),
        h('tbody', {}, rows)),
      btns.length ? h('div', { class: 'row' }, btns) : null,
      can_verify ? h('div', { class: 'row' },
        h('label', { class: 'check' }, giveBack, 'إرجاع المتبقي إلى مستودع الفرع'),
        !session.evening_submitted ? h('label', { class: 'check' }, noRep, 'المندوب غير موجود (إغلاق بدون جرده)') : null) : null));
  }

  // ----- تحميل سيارة جديدة (أمين المخزن/المدير) -----
  if (staff) {
    const vans = warehouses.filter((w) => w.type === 'van' && w.rep_id && w.is_active);
    const repSel = h('select', { required: true }, h('option', { value: '' }, '— اختر المندوب —'),
      vans.map((v) => h('option', { value: v.rep_id }, `${v.rep_name}${me.role === 'admin' ? ` (${v.branch_name})` : ''}`)));
    const note = h('input', { placeholder: 'اختياري' });
    const editor = itemsEditor(products);

    main.append(card('تحميل سيارة جديد',
      h('p', { class: 'muted' }, 'تُخصم الكميات من مستودع الفرع وتُضاف لسيارة المندوب. إن كانت الكمية غير كافية يُرفض الطلب كله.'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          let items;
          try { items = editor.getItems(); } catch (err) { return flash(err.message); }
          run(async () => {
            const r = await api('POST', '/api/load-sessions', { rep_id: Number(repSel.value), items, note: note.value || undefined });
            openSessionId = r.id;
          }, { okMessage: 'تم تحميل السيارة. اطلب من المندوب جرد الصباح.' });
        },
      },
        h('div', { class: 'grid' }, field('المندوب', repSel), field('ملاحظة', note)),
        editor.node,
        h('button', { class: 'primary', type: 'submit' }, 'تحميل'))));
  }
}

// =====================================================
//              تقرير الفروقات (للمدراء)
// =====================================================
const KIND_LABELS = {
  morning: 'جرد الصباح',
  rep_evening: 'جرد المندوب المسائي',
  close: 'التحقق والإغلاق',
  spot_check: 'جرد مفاجئ',
};

export async function viewVariances(main) {
  const { events } = await api('GET', '/api/variances');
  main.append(card('تقرير الفروقات',
    h('p', { class: 'muted' }, 'كل جرد ظهر فيه فرق مع النظام، أو اختلف فيه جرد المندوب عن الجرد المؤكَّد. الفروقات السالبة = نقص.'),
    table(['الوقت', 'النوع', 'المندوب', 'بواسطة', 'التفاصيل'],
      events.map((e) => h('tr', {},
        h('td', {}, fmtTime(e.at)),
        h('td', {}, KIND_LABELS[e.kind] || e.kind, e.without_rep ? ' (بدون المندوب)' : ''),
        h('td', {}, e.rep_name),
        h('td', {}, e.by_name || '—'),
        h('td', { class: 'wrap' },
          e.variances.map((v) => h('div', { class: v.variance < 0 ? 'neg' : 'pos' }, varianceText(v))),
          e.rep_mismatch.map((m) => h('div', { class: 'neg' }, mismatchText(m)))))),
      { empty: 'لا توجد فروقات مسجّلة. 👍' })));
}
