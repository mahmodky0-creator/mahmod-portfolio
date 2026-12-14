// سجل العمليات (للمدير العام فقط): من فعل ماذا ومتى
import { h, api, field, state, card, table, fmtTime } from '../lib.js';

const LABELS = {
  login: 'تسجيل دخول', 'password.change': 'تغيير كلمة سر (بنفسه)', 'user.password_reset': 'إعادة تعيين كلمة سر',
  'user.revoke_sessions': 'إنهاء جلسات', 'user.create': 'إضافة مستخدم', 'user.update': 'تعديل مستخدم',
  'branch.create': 'إضافة فرع', 'branch.update': 'تعديل فرع', 'invoice.issue': 'إصدار فاتورة', 'invoice.cancel': 'إلغاء فاتورة',
  'invoice.approve': 'موافقة على تجاوز سقف', 'payment.create': 'قبض دفعة', 'payment.void': 'إلغاء دفعة', 'journal.create': 'سند قيد',
  'return.create': 'طلب مرتجع', 'return.approve': 'اعتماد مرتجع', 'return.reject': 'رفض مرتجع',
  'stock.receive': 'إدخال بضاعة', 'stock.adjust': 'تسوية مخزون', 'stock.damage': 'تالف', 'rate.set': 'سعر صرف',
  'rep_ledger.handover': 'تسليم نقد', 'rep_ledger.shortage': 'عجز على مندوب', 'rep_ledger.waive': 'إعفاء من ذمة',
  'backup.download': 'تنزيل نسخة احتياطية', 'customer.create': 'إضافة عميل', 'customer.update': 'تعديل عميل', 'price.set': 'تغيير سعر',
};
const GROUPS = [['', 'الكل'], ['user.password_reset', 'إعادة كلمات السر'], ['user.', 'المستخدمون'], ['login', 'الدخول'], ['logout', 'الخروج'],
  ['invoice.', 'الفواتير'], ['payment.', 'الدفعات'], ['return.', 'المرتجعات'], ['stock.', 'المخزون'], ['rep_ledger.', 'ذمم المندوبين']];

let filter = { action: '', from: '', to: '' };

export async function viewAudit(main) {
  const q = new URLSearchParams({ limit: '300' });
  for (const [k, v] of Object.entries(filter)) if (v) q.set(k, v);
  const { entries } = await api('GET', `/api/audit?${q}`);

  const action = h('select', {}, GROUPS.map(([v, t]) => h('option', { value: v, ...(v === filter.action ? { selected: true } : {}) }, t)));
  const from = h('input', { type: 'date', value: filter.from });
  const to = h('input', { type: 'date', value: filter.to });
  main.append(card('سجل العمليات',
    h('p', { class: 'muted' }, 'كل عملية مهمة بالنظام مسجّلة هنا باسم من نفّذها. كلمات السر لا تُسجَّل أبداً.'),
    h('form', { class: 'row', 'data-nodraft': true, onsubmit: (e) => { e.preventDefault(); filter = { action: action.value, from: from.value, to: to.value }; state.refresh(); } },
      field('النوع', action), field('من', from), field('إلى', to), h('button', { class: 'primary', type: 'submit' }, 'عرض')),
    table(['الوقت', 'المنفّذ', 'العملية', 'على', 'تفاصيل'], entries.map((e) => h('tr', {},
      h('td', {}, fmtTime(e.created_at)), h('td', {}, e.user_name || '—'), h('td', {}, LABELS[e.action] || e.action),
      h('td', {}, e.target_username || (e.entity ? `${e.entity} #${e.entity_id ?? ''}` : '—')),
      h('td', { class: 'wrap muted' }, e.details || '')))), { empty: 'لا عمليات' }));
}
