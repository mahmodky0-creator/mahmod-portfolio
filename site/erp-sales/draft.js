// الحفظ التلقائي: كل ما يُكتب بأي نموذج يُحفظ فوراً على جهاز المستخدم (localStorage)،
// ويُسترجع إذا خرج من الصفحة بالغلط أو أُغلق المتصفح. ينتهي الحفظ عند نجاح الإرسال.
// المسودة تبقى على الجهاز فقط ولا تُرسل للخادم (حتى لا تصل فاتورة ناقصة لقاعدة البيانات).
import { h, state, fmtTime } from './lib.js';

const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const SKIP_TYPES = new Set(['password', 'file', 'hidden', 'button', 'submit']);

// نسخة العرض: المسودات بالذاكرة فقط ولا تُحفظ على جهاز الزائر
const mem = new Map();
const store = {
  get(k) { return mem.get(k) ?? null; },
  set(k, v) { mem.set(k, v); },
  del(k) { mem.delete(k); },
};

const storageKey = (key) => `draft:${state.me?.id ?? 0}:${key}`;

// الحقول العادية داخل النموذج، باستثناء ما بداخل محرر البنود (له حفظه الخاص)
const plainFields = (root) =>
  [...root.querySelectorAll('input, select, textarea')].filter(
    (el) => !SKIP_TYPES.has(el.type) && !el.closest('[data-draft-skip]') && !el.closest('.items-editor')
  );
const editors = (root) => [...root.querySelectorAll('.items-editor')];

function capture(root) {
  return {
    fields: plainFields(root).map((el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value)),
    items: editors(root).map((e) => (e._draft ? e._draft.get() : null)),
  };
}

// نموذج لم يُغيَّر عن حالته الأصلية = لا مسودة (حتى لا نحفظ القيم الافتراضية كأنها مسودة)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function restore(root, snap) {
  const fields = plainFields(root);
  if (fields.length !== snap.fields.length) return false;
  fields.forEach((el, i) => {
    const v = snap.fields[i];
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v;
    else if (el.tagName === 'SELECT') { if ([...el.options].some((o) => o.value === v)) el.value = v; }
    else el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  editors(root).forEach((e, i) => { if (e._draft && snap.items[i]) e._draft.set(snap.items[i]); });
  return true;
}

export function clearDraft(key) { store.del(storageKey(key)); }

// يربط نموذجاً واحداً (أو أي حاوية) بالحفظ التلقائي
export function attachDraft(root, key) {
  const k = storageKey(key);
  root._draftKey = key;
  let timer = null;
  const pristine = capture(root);

  const save = () => {
    if (!root.isConnected) return; // نموذج قديم أُعيد رسمه: لا نعيد حفظ مسودته
    const snap = capture(root);
    if (same(snap, pristine)) return store.del(k);
    store.set(k, JSON.stringify({ t: Date.now(), ...snap }));
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(save, 300); };
  root.addEventListener('input', later);
  root.addEventListener('change', later);
  // حفظ فوري عند مغادرة الصفحة أو إخفائها (قفل الشاشة، تبديل التطبيق)
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const raw = store.get(k);
  if (!raw) return;
  let snap;
  try { snap = JSON.parse(raw); } catch { return store.del(k); }
  if (!snap || Date.now() - snap.t > MAX_AGE_MS) return store.del(k);
  if (!restore(root, snap)) return store.del(k);

  const banner = h('div', { class: 'draft-banner' },
    h('span', {}, `استُرجعت بيانات لم تُحفظ بعد (${fmtTime(new Date(snap.t).toISOString().slice(0, 19).replace('T', ' '))})`),
    h('button', { type: 'button', class: 'link', onclick: () => { store.del(k); state.refresh(); } }, 'مسح وبدء من جديد'));
  root.prepend(banner);
}

// يربط كل نماذج الصفحة الحالية. المفتاح: التبويب + رقم النموذج + عدد الحقول.
export function attachAll(main, tab) {
  [...main.querySelectorAll('form:not([data-nodraft])')].forEach((form, i) => {
    attachDraft(form, `${tab}:${i}:${plainFields(form).length}`);
  });
}

// آخر نموذج أُرسل: إذا نجح الإجراء (run) نحذف مسودته
let lastSubmitted = null;
document.addEventListener('submit', (e) => { lastSubmitted = e.target; }, true);
export function clearSubmittedDraft() {
  if (lastSubmitted && lastSubmitted._draftKey) clearDraft(lastSubmitted._draftKey);
  lastSubmitted = null;
}
