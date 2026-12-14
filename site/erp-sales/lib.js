// أدوات مشتركة للواجهة.
// ملاحظة أمان: نبني العناصر بـ textContent/append (وليس innerHTML) حتى لا يمكن حقن كود عبر الأسماء.

export const ROLE_LABELS = {
  admin: 'مدير عام',
  branch_manager: 'مدير فرع',
  accountant: 'محاسب',
  storekeeper: 'أمين مخزن',
  rep: 'مندوب',
};

export const MOVEMENT_LABELS = {
  purchase: 'إدخال بضاعة',
  load_out: 'تحميل (خروج)',
  load_in: 'تحميل (دخول)',
  sale: 'بيع',
  return: 'مرتجع',
  damage: 'تالف / فاقد',
  count_adjust: 'تسوية جرد',
  transfer: 'نقل',
};

// حالة مشتركة بين app.js والواجهات (يضبطها app.js)
export const state = { me: null, refresh: async () => {}, relogin: () => {}, onSuccess: null, goTab: () => {} };

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'value') node.value = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) node.append(child);
  }
  return node;
}

export async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    // لا اتصال: لا نحفظ شيئاً على الجهاز، العملية لم تتم
    const err = new Error('لا يوجد اتصال بالإنترنت. لم تتم العملية، حاول من جديد عند توفر الشبكة.');
    err.network = true;
    throw err;
  }
  let data = {};
  try { data = await res.json(); } catch { /* رد فارغ */ }
  if (!res.ok) {
    const err = new Error(data.error || 'حدث خطأ غير متوقع');
    err.status = res.status;
    err.details = data.errors;
    throw err;
  }
  return data;
}

// قراءة مباشرة من الخادم (لا نسخ محفوظة على الجهاز: يجب أن يكون المندوب متصلاً)
export const cachedGet = (url) => api('GET', url);

// تنبيه واضح + زر انتقال لتبويب، يُستعمل حين تكون قائمة مطلوبة فارغة (مثلاً لا يوجد فرع)
export const emptyNotice = (text, tabKey, buttonLabel) =>
  h('div', { class: 'flash warn' }, text, ' ', h('button', { type: 'button', class: 'link', onclick: () => state.goTab(tabKey) }, buttonLabel));

export const field = (label, input) => h('label', {}, label, input);
export const flashBox = () => h('div', { id: 'flash' });

export function flash(message, kind = 'err', details) {
  const box = document.getElementById('flash');
  if (!box) return;
  const lines = Array.isArray(details) && details.length
    ? h('ul', {}, details.map((d) => h('li', {}, typeof d === 'string' ? d : `الصف ${d.row}: ${d.message}`)))
    : null;
  box.replaceChildren(h('div', { class: `flash ${kind}` }, message, lines));
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// ينفّذ إجراءً، ثم يعيد رسم الصفحة، ويعرض النتيجة. okMessage نص أو دالة ترجع نصاً أو {message, kind}.
export async function run(action, { okMessage, refresh = true } = {}) {
  try {
    const result = await action();
    state.onSuccess?.();
    if (refresh) await state.refresh();
    if (okMessage) {
      const m = typeof okMessage === 'function' ? okMessage(result) : okMessage;
      if (m && typeof m === 'object') flash(m.message, m.kind || 'ok');
      else if (m) flash(m, 'ok');
    }
    return result;
  } catch (err) {
    if (err.status === 401) return state.relogin();
    flash(err.message, 'err', err.details);
  }
}

export const statusBadge = (active) =>
  h('span', { class: active ? 'badge ok' : 'badge off' }, active ? 'فعّال' : 'معطّل');

export const card = (title, ...children) => h('section', { class: 'card' }, title && h('h2', {}, title), children);

export function table(headers, rows, { empty = 'لا توجد بيانات' } = {}) {
  if (!rows.length) return h('p', { class: 'muted' }, empty);
  return h('table', {},
    h('thead', {}, h('tr', {}, headers.map((t) => h('th', {}, t)))),
    h('tbody', {}, rows));
}

// ---------- الأرقام ----------
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function normDigits(str) {
  return String(str ?? '')
    .replace(/[٠-٩]/g, (d) => ARABIC_DIGITS.indexOf(d))
    .replace(/٫/g, '.')
    .replace(/[٬،,]/g, '')
    // رموز العملة والمسافات التي يكتبها المستخدم بجانب الرقم: 500$ ، $500 ، 500 دولار ، 1000 ل.س
    .replace(/\$|usd|syp|دولار|ليرة|ل\.?\s?س\.?/gi, '')
    .replace(/[\s\u00a0\u200e\u200f]/g, '');
}

// نص → رقم (أو NaN)
export const num = (str) => {
  const s = normDigits(str);
  return s === '' ? NaN : Number(s);
};

export const toMinor = (str) => {
  const n = num(str);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};

const CUR = { USD: '$', SYP: 'ل.س' };
export const currencyName = (c) => CUR[c] || c;
export function money(minor, currency) {
  const v = Number(minor) / 100;
  const text = v.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${text} ${currencyName(currency)}`;
}

export const fmtQty = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });

// 243 قطعة = "10 كرتونة + 3 قطعة" (حسب أكبر وحدة مناسبة)
export function qtyText(qtyBase, baseUnit, units = []) {
  const base = `${fmtQty(qtyBase)} ${baseUnit}`;
  const big = units
    .filter((u) => u.factor_to_base > 1 && qtyBase >= u.factor_to_base)
    .sort((a, b) => b.factor_to_base - a.factor_to_base)[0];
  if (!big) return base;
  const whole = Math.floor(qtyBase / big.factor_to_base);
  const rest = Math.round((qtyBase - whole * big.factor_to_base) * 1000) / 1000;
  return `${base} (${fmtQty(whole)} ${big.name}${rest ? ` + ${fmtQty(rest)} ${baseUnit}` : ''})`;
}

export const unitLabel = (u, baseUnit) =>
  u.factor_to_base === 1 ? u.name : `${u.name} (${fmtQty(u.factor_to_base)} ${baseUnit})`;

// ---------- محرر بنود (مادة + وحدة + كمية) ----------
// يرجع {node, getItems()}. getItems يرمي خطأ برسالة واضحة إن كان فيه سطر ناقص.
export function itemsEditor(products, { allowZero = false, label = 'الكمية' } = {}) {
  const active = products.filter((p) => p.is_active);
  const rowsBox = h('div', { class: 'items' });
  const rows = [];

  const addRow = () => {
    const product = h('select', {}, h('option', { value: '' }, '— اختر المادة —'),
      active.map((p) => h('option', { value: p.id }, p.name)));
    const unit = h('select', {});
    const qty = h('input', { type: 'text', inputmode: 'decimal', placeholder: label, size: 8 });
    const row = h('div', { class: 'item-row' }, product, unit, qty,
      h('button', { type: 'button', class: 'link', onclick: () => {
        rows.splice(rows.indexOf(entry), 1);
        row.remove();
      } }, 'حذف'));
    const entry = { product, unit, qty };

    product.addEventListener('change', () => {
      const p = active.find((x) => x.id === Number(product.value));
      unit.replaceChildren(...(p ? p.units.map((u) => h('option', { value: u.id }, unitLabel(u, p.base_unit))) : []));
    });
    rows.push(entry);
    rowsBox.append(row);
  };
  addRow();

  const node = h('div', { class: 'items-editor' }, rowsBox,
    h('button', { type: 'button', class: 'secondary', onclick: addRow }, '+ إضافة مادة'));

  // للحفظ التلقائي: لقطة من السطور واسترجاعها
  node._draft = {
    get: () => rows.map((r) => ({ product: r.product.value, unit: r.unit.value, qty: r.qty.value })),
    set: (snap) => {
      rowsBox.replaceChildren();
      rows.length = 0;
      const list = snap.length ? snap : [{}];
      for (const s of list) {
        addRow();
        const r = rows[rows.length - 1];
        if (s.product && [...r.product.options].some((o) => o.value === s.product)) {
          r.product.value = s.product;
          r.product.dispatchEvent(new Event('change'));
          if ([...r.unit.options].some((o) => o.value === s.unit)) r.unit.value = s.unit;
        }
        r.qty.value = s.qty ?? '';
      }
    },
  };

  const getItems = () => {
    const items = rows
      .filter((r) => r.product.value || r.qty.value.trim())
      .map((r, i) => {
        const q = num(r.qty.value);
        if (!r.product.value) throw new Error(`السطر ${i + 1}: اختر المادة`);
        if (!Number.isFinite(q) || q < 0 || (!allowZero && q === 0)) throw new Error(`السطر ${i + 1}: ${label} غير صالحة`);
        return { product_id: Number(r.product.value), unit_id: Number(r.unit.value), qty: q };
      });
    if (!items.length) throw new Error('أضف مادة واحدة على الأقل');
    return items;
  };
  return { node, getItems };
}

// ---------- الصلاحيات (نفس قواعد الخادم، للإخفاء فقط؛ الخادم هو من يفرضها) ----------
export const can = {
  editCatalog: (role) => ['admin', 'accountant'].includes(role),
  stockStaff: (role) => ['admin', 'branch_manager', 'storekeeper'].includes(role),
  manageCustomers: (role) => ['admin', 'branch_manager'].includes(role),
  addCustomer: (role) => ['admin', 'branch_manager', 'rep'].includes(role),
};

// وقت الخادم (UTC) → وقت جهاز المستخدم
export function fmtTime(sqlTime) {
  if (!sqlTime) return '—';
  const d = new Date(sqlTime.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? sqlTime : d.toLocaleString('en-GB', { hour12: false, dateStyle: 'short', timeStyle: 'short' });
}
