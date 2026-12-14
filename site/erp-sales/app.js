// الواجهة الرئيسية: تسجيل الدخول + التبويبات حسب الدور
import { h, api, field, flash, flashBox, state, ROLE_LABELS, card } from './lib.js';
import { viewBranches, viewUsers, viewAccount } from './views/admin.js';
import { viewProducts, viewPrices } from './views/catalog.js';
import { viewCustomers } from './views/customers.js';
import { viewStock, viewLoading, viewVariances } from './views/stock.js';
import { viewInvoices, viewAccounts, viewLedger, viewRates } from './views/sales.js';
import { viewReturns } from './views/returns.js';
import { viewReports } from './views/reports.js';
import { viewAudit } from './views/audit.js';
import { viewBackup, download as downloadBackup } from './views/backup.js';
import { viewPurchases } from './views/purchases.js';
import { viewDashboard, DASH_SECTIONS } from './views/dashboard.js';
import { dropdown, menuItem, icon, initial, userDock, fmtBytes, HOME_GROUPS } from './nav.js';
import { viewOrg } from './views/org.js';
import { attachAll, clearSubmittedDraft } from './draft.js';

const app = document.getElementById('app');
let tab = null;
let dashSection = 'happened';

// [المفتاح، التسمية، من يراه]
function tabsFor(role) {
  const all = [
    ['branches', role === 'admin' ? 'الفروع' : 'فرعي', ['admin', 'branch_manager']],
    ['users', 'المستخدمون', ['admin', 'branch_manager']],
    ['products', 'المنتجات', ['admin', 'branch_manager', 'accountant', 'storekeeper', 'rep']],
    ['prices', 'الأسعار', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['customers', role === 'rep' ? 'عملائي' : 'العملاء', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['org', 'الهيكل', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['invoices', role === 'rep' ? 'فاتورة / فواتيري' : 'الفواتير', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['returns', 'المرتجعات', ['admin', 'branch_manager', 'rep']],
    ['purchases', 'المشتريات', ['admin', 'branch_manager', 'accountant']],
    ['accounts', 'الحسابات والدفعات', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['ledger', role === 'rep' ? 'ذمتي' : 'ذمم المندوبين', ['admin', 'branch_manager', 'accountant', 'rep']],
    ['reports', 'التقارير', ['admin', 'branch_manager', 'accountant']],
    ['rates', 'الصرف والخصومات', ['admin', 'branch_manager', 'accountant']],
    ['stock', role === 'rep' ? 'المواد المتوفرة' : 'المخزون', ['admin', 'branch_manager', 'accountant', 'storekeeper', 'rep']],
    ['loading', role === 'rep' ? 'جلستي' : 'التحميل اليومي', ['admin', 'branch_manager', 'storekeeper', 'rep']],
    ['variances', 'تقرير الفروقات', ['admin', 'branch_manager']],
    ['dashboard', 'لوحة الإدارة', ['admin', 'branch_manager', 'accountant']],
    ['audit', 'سجل العمليات', ['admin']],
    ['backup', 'النسخ الاحتياطي', ['admin']],
    ['account', 'حسابي', ['admin', 'branch_manager', 'accountant', 'storekeeper', 'rep']],
  ];
  return all.filter(([, , roles]) => roles.includes(role)).map(([key, label]) => [key, label]);
}

const VIEWS = {
  org: viewOrg,
  branches: viewBranches,
  users: viewUsers,
  products: viewProducts,
  prices: viewPrices,
  customers: viewCustomers,
  invoices: viewInvoices,
  returns: viewReturns,
  accounts: viewAccounts,
  ledger: viewLedger,
  rates: viewRates,
  reports: viewReports,
  stock: viewStock,
  loading: viewLoading,
  variances: viewVariances,
  audit: viewAudit,
  backup: viewBackup,
  purchases: viewPurchases,
  dashboard: viewDashboard,
  account: (main) => viewAccount(main),
};

// ---------- تسجيل الدخول ----------
function showLogin(message) {
  state.me = null;
  clearTimeout(idleTimer);
  const user = h('input', { name: 'username', autocomplete: 'username', required: true, autofocus: true });
  const pass = h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const error = flashBox();
  if (message) error.append(h('div', { class: 'flash err' }, message));

  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        state.me = (await api('POST', '/api/login', { username: user.value, password: pass.value })).user;
        tab = null;
        render();
      } catch (err) {
        flash(err.message);
        pass.value = '';
      }
    },
  },
    field('اسم المستخدم', user),
    field('كلمة السر', pass),
    h('button', { class: 'primary', type: 'submit' }, 'دخول'));

  app.replaceChildren(
    h('div', { class: 'login-wrap' },
      h('div', { class: 'card login-card' },
        h('h1', {}, 'نظام المبيعات والتوزيع'),
        h('p', {}, 'سجّل الدخول للمتابعة'),
        error, form)));
}

// ---------- تغيير كلمة السر الإجباري (حساب جديد أو كلمة مؤقتة) ----------
function showForcedChange() {
  const cur = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const next = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '10' });
  const again = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '10' });
  const error = flashBox();
  app.replaceChildren(h('div', { class: 'login-wrap' }, h('div', { class: 'card login-card' },
    h('h1', {}, 'غيّر كلمة السر'),
    h('p', {}, 'كلمتك الحالية مؤقتة. اختر كلمة سر خاصة بك للمتابعة (10 أحرف على الأقل، بدون اسم المستخدم).'),
    error,
    h('form', {
      'data-nodraft': true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (next.value !== again.value) return flash('كلمتا السر الجديدتان غير متطابقتين');
        try {
          await api('POST', '/api/me/password', { current_password: cur.value, new_password: next.value });
          state.me.must_change_password = false;
          render();
        } catch (err) {
          if (err.status === 401) return showLogin('انتهت الجلسة، سجّل الدخول من جديد');
          flash(err.message);
        }
      },
    },
      field('كلمة السر المؤقتة الحالية', cur), field('كلمة السر الجديدة', next), field('أعد كتابة الجديدة', again),
      h('button', { class: 'primary', type: 'submit' }, 'حفظ ومتابعة'),
      h('button', { class: 'link', type: 'button', onclick: async () => { await api('POST', '/api/logout').catch(() => {}); showLogin(); } }, 'خروج')))));
}

// ---------- الخروج التلقائي عند الخمول ----------
const IDLE_MS = 30 * 60 * 1000;
let idleTimer = null;
function armIdle() {
  clearTimeout(idleTimer);
  if (!state.me) return;
  idleTimer = setTimeout(async () => {
    await api('POST', '/api/logout').catch(() => {});
    showLogin('تم تسجيل الخروج لعدم النشاط. ما كتبته في النماذج محفوظ على جهازك.');
  }, IDLE_MS);
  idleTimer.unref?.(); // بالمتصفح لا يوجد unref؛ هذا فقط لاختبارات Node حتى لا يبقى المؤقت العملية حيّة
}
for (const ev of ['click', 'keydown', 'touchstart', 'pointerdown']) window.addEventListener(ev, armIdle, { passive: true });

// ---------- الهيكل ----------
const go = (key, close) => { close?.(); tab = key; flashClear(); render(); };
const logout = async () => { await api('POST', '/api/logout').catch(() => {}); showLogin(); };
const kv = (k, v, cls = '') => h('div', { class: `kv ${cls}` }, h('span', {}, k), h('b', {}, v));
const agoText = (iso) => {
  if (!iso) return 'لا يوجد';
  const hrs = (Date.now() - new Date(iso).getTime()) / 3600000;
  return hrs < 1 ? 'قبل أقل من ساعة' : hrs < 48 ? `قبل ${Math.round(hrs)} ساعة` : `قبل ${Math.round(hrs / 24)} يوماً`;
};

// قائمة «الرئيسية»: كل الصفحات مجمّعة حسب القسم
function homeMenu(tabs, labelOf) {
  const homeKeys = new Set(HOME_GROUPS.flatMap(([, items]) => items.map(([k]) => k)));
  return dropdown({
    key: 'home', label: 'الرئيسية', ic: 'home', current: homeKeys.has(tab),
    build: (panel, close) => {
      let i = 0;
      for (const [title, items] of HOME_GROUPS) {
        const shown = items.filter(([k]) => labelOf.has(k));
        if (!shown.length) continue;
        panel.append(h('div', { class: 'dd-head' }, title));
        for (const [k, ic] of shown) panel.append(menuItem({ label: labelOf.get(k), ic, active: k === tab, onclick: () => go(k, close) }, i++));
      }
    },
  });
}

function dashboardMenu() {
  const icons = { happened: 'clock', now: 'eye', will: 'spark' };
  return dropdown({
    key: 'dash', label: 'لوحة الإدارة', ic: 'dash', current: tab === 'dashboard',
    build: (panel, close) => {
      panel.append(h('div', { class: 'dd-head' }, 'تابع كل شيء بالأرقام والرسوم'));
      DASH_SECTIONS.forEach(([k, label], i) => panel.append(menuItem({ label, ic: icons[k], active: tab === 'dashboard' && dashSection === k, onclick: () => { dashSection = k; go('dashboard', close); } }, i)));
    },
  });
}

// قائمة النسخ الاحتياطي: كل ما يلزم معرفته عنها
function backupMenu() {
  return dropdown({
    key: 'backup', label: 'النسخ الاحتياطي', ic: 'shield', wide: true, current: tab === 'backup',
    build: async (panel, close) => {
      panel.append(h('p', { class: 'muted pad' }, 'جارٍ تحميل معلومات النسخ...'));
      try {
        const { backups, newest, info } = await api('GET', '/api/admin/backups');
        const ageH = newest ? (Date.now() - new Date(newest).getTime()) / 3600000 : null;
        const stale = ageH === null || ageH > 36;
        const lowDisk = info.disk && info.disk.free / info.disk.total < 0.1;
        panel.replaceChildren(
          h('div', { class: stale || lowDisk ? 'bk-state bad' : 'bk-state good' },
            h('b', {}, stale ? (ageH === null ? 'لا توجد نسخة احتياطية!' : 'النسخ متأخرة') : 'النسخ الاحتياطي سليم'),
            h('small', {}, `آخر نسخة: ${agoText(newest)}`)),
          lowDisk && h('p', { class: 'flash err' }, 'المساحة الحرة على القرص أقل من 10%. النسخ قد تفشل.'),
          h('div', { class: 'kv-grid' },
            kv('عدد النسخ المحفوظة', String(info.count)),
            kv('حجم كل النسخ', fmtBytes(info.total_size)),
            kv('حجم القاعدة الحالية', fmtBytes(info.db_size)),
            kv('المساحة الحرة بالقرص', info.disk ? fmtBytes(info.disk.free) : 'غير معروفة'),
            kv('النسخة القادمة المتوقعة', info.next_expected ? new Date(info.next_expected).toLocaleString('en-GB') : '—'),
            kv('آخر تنزيل يدوي', info.last_download ? agoText(`${info.last_download.replace(' ', 'T')}Z`) : 'لم تُنزَّل نسخة بعد')),
          h('div', { class: 'kv wide-kv' }, h('span', {}, 'الجدولة'), h('b', {}, info.schedule)),
          h('div', { class: 'kv wide-kv' }, h('span', {}, 'مدة الاحتفاظ'), h('b', {}, info.retention)),
          h('div', { class: 'kv wide-kv' }, h('span', {}, 'مكان الحفظ على الخادم'), h('b', { class: 'ltr' }, info.folder)),
          h('p', { class: 'muted pad-s' }, 'النسخ داخل نفس الجهاز تضيع معه إن تلف. نزّل نسخة دورياً واحفظها خارجه.'),
          h('div', { class: 'row dd-actions' },
            h('button', { class: 'primary', type: 'button', onclick: async (e) => { e.target.disabled = true; try { flash(`نُزّلت النسخة ${await downloadBackup()}`, 'ok'); } catch (err) { flash(err.message); } finally { e.target.disabled = false; } } }, 'تنزيل نسخة جديدة الآن'),
            h('button', { class: 'secondary', type: 'button', onclick: () => go('backup', close) }, 'صفحة النسخ الكاملة')));
      } catch (err) { panel.replaceChildren(h('p', { class: 'flash err' }, err.message)); }
    },
  });
}

// قائمة «حسابي»: ملف المستخدم الشخصي
function profileMenu(me) {
  return dropdown({
    key: 'me', label: 'حسابي', ic: 'user', current: tab === 'account',
    build: (panel, close) => {
      panel.append(
        h('div', { class: 'profile' },
          h('span', { class: 'avatar big' }, initial(me.full_name)),
          h('div', {}, h('b', {}, me.full_name), h('small', {}, ROLE_LABELS[me.role]))),
        h('div', { class: 'kv-grid' },
          kv('اسم المستخدم', me.username || '—', 'ltr'),
          kv('الفرع', me.branch_name || 'كل الفروع'),
          kv('الهاتف', me.phone || '—', 'ltr')),
        menuItem({ label: 'الملف الشخصي وتغيير كلمة السر', ic: 'key', active: tab === 'account', onclick: () => go('account', close) }, 0));
    },
  });
}

async function render() {
  const me = state.me;
  armIdle();
  if (me.must_change_password) return showForcedChange();
  const tabs = tabsFor(me.role);
  const labelOf = new Map(tabs);
  const canDash = labelOf.has('dashboard');
  if (!tabs.some(([key]) => key === tab)) tab = canDash ? 'dashboard' : tabs[0][0];

  const main = h('main', { class: 'page-in' }, flashBox());
  app.replaceChildren(
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, 'نظام المبيعات والتوزيع'),
      h('nav', { class: 'menu-bar' },
        homeMenu(tabs, labelOf),
        canDash && dashboardMenu(),
        labelOf.has('backup') && backupMenu(),
        profileMenu(me))),
    main,
    userDock(me, logout));

  try {
    await VIEWS[tab](main, { me, section: dashSection, goSection: (k) => { dashSection = k; render(); } });
    attachAll(main, tab);
  } catch (err) {
    if (err.status === 401) return showLogin('انتهت الجلسة، سجّل الدخول من جديد');
    main.append(card('', h('p', { class: 'muted' }, 'تعذّر تحميل الصفحة.')));
    flash(err.message);
  }
}

function flashClear() {
  document.getElementById('flash')?.replaceChildren();
}

state.refresh = render;
state.goTab = (key) => { tab = key; flashClear(); render(); };
state.onSuccess = clearSubmittedDraft;
state.relogin = () => showLogin('انتهت الجلسة، سجّل الدخول من جديد');

// ---------- البداية ----------
(async () => {
  try {
    state.me = (await api('GET', '/api/me')).user;
    render();
  } catch {
    showLogin();
  }
})();
