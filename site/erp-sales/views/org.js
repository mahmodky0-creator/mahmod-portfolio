// الهيكل: الشركة ← الفروع ← المندوبين ← العملاء (شجرة قابلة للفتح) مع الأعداد، ونقل العملاء بين المندوبين
import { h, api, run, state, card, fmtTime } from '../lib.js';

const MANAGERS = ['admin', 'branch_manager'];
const opened = new Set(); // يبقى ما فتحه المستخدم بعد التحديث

const stat = (n, label) => h('div', { class: 'stat' }, h('div', { class: 'stat-n' }, String(n)), h('div', { class: 'muted' }, label));

export async function viewOrg(main, { me }) {
  const tree = await api('GET', '/api/org/tree');
  const manager = MANAGERS.includes(me.role);
  if (me.role === 'admin') {
    const al = await api('GET', '/api/admin/alerts').catch(() => null);
    if (al?.resets.length) {
      main.append(h('div', { class: 'flash warn' }, h('strong', {}, 'إعادة تعيين كلمات سر (آخر 7 أيام):'),
        h('ul', {}, al.resets.map((r) => h('li', {}, `${fmtTime(r.created_at)} — ${r.by_name || '?'} أعاد تعيين كلمة سر ${r.target_name || r.target_username || ''}`)))));
    }
    if (al?.rejected_rates) main.append(h('div', { class: 'flash warn' }, `رُفض ${al.rejected_rates} سعر صرف تلقائي هذا الأسبوع (خارج المجال أو قفزة كبيرة). راجع سجل العمليات.`));
  }

  main.append(card('هيكل الشركة',
    h('div', { class: 'stats' }, stat(tree.totals.customers, 'عميل'), stat(tree.totals.reps, 'مندوب'), stat(tree.totals.branches, 'فرع')),
    h('p', { class: 'muted' }, 'اضغط على الفرع ثم المندوب لترى عملاءه.' + (manager ? ' وتقدر تنقل عملاء من مندوب لآخر.' : ''))));

  // عقدة قابلة للفتح، تحمّل محتواها عند أول فتح
  const node = (key, summaryText, load, extraClass = '') => {
    const body = h('div', { class: 'tree-body' });
    const d = h('details', { class: `tree-node ${extraClass}` }, h('summary', {}, summaryText), body);
    let loaded = false;
    const fill = async () => {
      if (loaded) return;
      loaded = true;
      try { await load(body); } catch (err) { body.append(h('p', { class: 'flash err' }, err.message)); loaded = false; }
    };
    d.addEventListener('toggle', () => { if (d.open) { opened.add(key); fill(); } else opened.delete(key); });
    if (opened.has(key)) { d.open = true; fill(); }
    return d;
  };

  const customersTable = (list, { repsInBranch, fromRepId, branchId }) => {
    const checks = new Map();
    const rows = list.map((c) => {
      const cb = manager ? h('input', { type: 'checkbox' }) : null;
      if (cb) checks.set(c.id, cb);
      return h('tr', {}, manager && h('td', {}, cb), h('td', {}, c.shop_name), h('td', {}, c.owner_name || '—'), h('td', {}, c.phone || '—'),
        h('td', {}, c.is_active ? h('span', { class: 'badge ok' }, 'فعّال') : h('span', { class: 'badge off' }, 'معطّل')));
    });
    const wrap = h('div', {});
    wrap.append(h('table', {}, h('thead', {}, h('tr', {}, manager && h('th', {}, ''), h('th', {}, 'المحل'), h('th', {}, 'صاحب المحل'), h('th', {}, 'الهاتف'), h('th', {}, 'الحالة'))), h('tbody', {}, rows)));
    if (!list.length) wrap.append(h('p', { class: 'muted' }, 'لا يوجد عملاء'));
    if (manager && list.length) {
      const targets = repsInBranch.filter((r) => r.is_active && r.id !== fromRepId);
      if (targets.length) {
        const sel = h('select', {}, targets.map((r) => h('option', { value: r.id }, r.full_name)));
        wrap.append(h('div', { class: 'row' },
          h('label', {}, 'نقل إلى المندوب', sel),
          h('button', { class: 'secondary', onclick: () => {
            const ids = [...checks].filter(([, cb]) => cb.checked).map(([cid]) => cid);
            if (!ids.length) return alert('حدّد عميلاً واحداً على الأقل');
            if (confirm(`نقل ${ids.length} عميل إلى المندوب المختار؟`)) run(() => api('POST', '/api/org/transfer', { customer_ids: ids, to_rep_id: Number(sel.value) }), { okMessage: (r) => `نُقل ${r.moved} عميل` });
          } }, 'نقل المحدد'),
          fromRepId && h('button', { class: 'danger', onclick: () => {
            if (confirm(`نقل كل عملاء هذا المندوب (${list.length}) إلى المندوب المختار؟`)) run(() => api('POST', '/api/org/transfer', { from_rep_id: fromRepId, to_rep_id: Number(sel.value) }), { okMessage: (r) => `نُقل ${r.moved} عميل` });
          } }, 'نقل كل عملائه')));
      } else wrap.append(h('p', { class: 'muted' }, 'لا يوجد مندوب آخر فعّال بنفس الفرع للنقل إليه.'));
    }
    return wrap;
  };

  if (tree.branches.length === 1) opened.add(`br:${tree.branches[0].id}`); // الفرع الوحيد يُفتح تلقائياً
  for (const b of tree.branches) {
    const repNodes = b.reps.map((r) =>
      node(`rep:${r.id}`, `${r.full_name}${r.is_active ? '' : ' (معطّل)'} — ${r.customers_count} عميل`, async (body) => {
        const q = me.role === 'rep' ? '/api/customers' : `/api/customers?rep_id=${r.id}`;
        body.append(customersTable((await api('GET', q)).customers, { repsInBranch: b.reps, fromRepId: r.id, branchId: b.id }));
      }, 'rep-node'));
    const unassigned = b.unassigned_count > 0 && node(`un:${b.id}`, `بدون مندوب — ${b.unassigned_count} عميل`, async (body) => {
      const q = `/api/customers?unassigned=1${me.role === 'admin' ? `&branch_id=${b.id}` : ''}`;
      body.append(customersTable((await api('GET', q)).customers, { repsInBranch: b.reps, fromRepId: null, branchId: b.id }));
    }, 'rep-node warn-node');

    main.append(h('section', { class: 'card' }, node(`br:${b.id}`,
      `${b.name}${b.governorate ? ` (${b.governorate})` : ''} — ${b.reps_count} مندوب — ${b.customers_count} عميل`,
      async (body) => { body.append(...repNodes, unassigned || ''); }, 'branch-node')));
  }
  if (!tree.branches.length) main.append(card('', h('p', { class: 'muted' }, 'لا توجد بيانات')));
}
