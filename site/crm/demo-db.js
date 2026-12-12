/* نظام إدارة العملاء: نسخة عرض للتصفح فقط.
   عميل وهمي يحل مكان مكتبة Supabase: بيانات تجريبية ثابتة، بدون شبكة وبدون مفاتيح،
   وأي عملية كتابة (إضافة/تعديل/حذف/ملاحظات/حسابات موظفين) تُرفض. */
(function () {
  'use strict';
  var DENY = { message: 'نسخة عرض للتصفح فقط: لا يمكن حفظ أو تعديل البيانات.' };
  var DAY = 864e5, now = Date.now();
  var ago = function (d) { return new Date(now - d * DAY).toISOString(); };

  var BRANCHES = [{ id: 1, name: 'فرع دمشق' }, { id: 2, name: 'فرع طرطوس' }, { id: 3, name: 'فرع حلب' }];
  var PROFILES = [
    { id: 'u-admin', full_name: 'المدير العام', role: 'admin', branch_id: null, phone: null, age: null },
    { id: 'u-m1', full_name: 'مدير فرع دمشق', role: 'branch_manager', branch_id: 1 },
    { id: 'u-m2', full_name: 'مدير فرع طرطوس', role: 'branch_manager', branch_id: 2 },
    { id: 'u-m3', full_name: 'مدير فرع حلب', role: 'branch_manager', branch_id: 3 },
    { id: 'u-s1', full_name: 'مندوب مبيعات 1', role: 'sales', branch_id: 1 },
    { id: 'u-s2', full_name: 'مندوب مبيعات 2', role: 'sales', branch_id: 2 },
    { id: 'u-s3', full_name: 'مندوب مبيعات 3', role: 'sales', branch_id: 3 }
  ];
  var prof = function (id) { return PROFILES.filter(function (p) { return p.id === id; })[0]; };

  // [الاسم، الشركة، المرحلة، القيمة، الفرع، المنطقة، المجموعة، الخط التجاري، المالك، أيام منذ الإنشاء، أيام منذ آخر تحديث، نشط]
  var RAW = [
    ['متجر الأمل', 'الأمل للمواد الغذائية', 'جديد', 1200000, 1, 'دمشق', 'B2C Retail', 'مواد غذائية', 'u-s1', 2, 2, true],
    ['شركة الفجر', 'الفجر للتجارة', 'تواصل', 3500000, 1, 'دمشق', 'B2B SMB', 'تجارة عامة', 'u-s1', 9, 4, true],
    ['مؤسسة الرافدين', 'الرافدين', 'عرض سعر', 8200000, 1, 'دمشق', 'B2B SMB', 'مواد بناء', 'u-m1', 21, 18, true],
    ['سوبرماركت النخيل', 'النخيل', 'تفاوض', 6400000, 1, 'دمشق', 'B2C Retail', 'مواد غذائية', 'u-s1', 30, 3, true],
    ['شركة البحر', 'البحر للتوزيع', 'مغلق - ربح', 12500000, 2, 'طرطوس', 'B2B SMB', 'توزيع', 'u-s2', 45, 6, true],
    ['متجر الساحل', 'الساحل', 'جديد', 900000, 2, 'طرطوس', 'B2C Retail', 'تجارة عامة', 'u-s2', 1, 1, true],
    ['مؤسسة الياسمين', 'الياسمين', 'تواصل', 2700000, 2, 'طرطوس', 'B2B SMB', 'مواد تنظيف', 'u-m2', 12, 16, true],
    ['شركة الأرز', 'الأرز', 'مغلق - ربح', 7300000, 2, 'طرطوس', 'B2B SMB', 'مواد غذائية', 'u-s2', 60, 10, true],
    ['متجر القلعة', 'القلعة', 'عرض سعر', 4100000, 3, 'حلب', 'B2C Retail', 'مواد غذائية', 'u-s3', 15, 5, true],
    ['شركة الشهباء', 'الشهباء للتجارة', 'تفاوض', 9800000, 3, 'حلب', 'B2B SMB', 'تجارة عامة', 'u-m3', 33, 20, true],
    ['مؤسسة الفرات', 'الفرات', 'مغلق - خسارة', 2200000, 3, 'حلب', 'B2B SMB', 'مواد بناء', 'u-s3', 50, 25, true],
    ['متجر الزيتون', 'الزيتون', 'مغلق - ربح', 5600000, 3, 'حلب', 'B2C Retail', 'مواد غذائية', 'u-s3', 40, 8, true],
    ['شركة السنديان', 'السنديان', 'تواصل', 1800000, 1, 'دمشق', 'B2B SMB', 'توزيع', 'u-s1', 7, 7, true],
    ['متجر الورد', 'الورد', 'جديد', 700000, 3, 'حلب', 'B2C Retail', 'تجارة عامة', 'u-s3', 3, 3, true],
    ['شركة القمر', 'القمر', 'عرض سعر', 3000000, 2, 'طرطوس', 'B2B SMB', 'مواد تنظيف', 'u-s2', 24, 22, true],
    ['متجر قديم', 'متجر قديم', 'تواصل', 500000, 1, 'دمشق', 'B2C Retail', 'تجارة عامة', 'u-s1', 90, 80, false]
  ];
  var NOTES = [
    [1, 'u-s1', 'تواصل أولي، العميل مهتم بكتالوج الأسعار.', 1],
    [3, 'u-m1', 'تم إرسال عرض السعر، بانتظار الرد.', 19],
    [3, 'u-s1', 'اتصال متابعة بدون رد.', 12],
    [4, 'u-s1', 'اتفقنا مبدئياً على شروط الدفع.', 3],
    [5, 'u-s2', 'تم إغلاق الصفقة وتسليم الطلب الأول.', 6]
  ];
  var LEADS = RAW.map(function (r, i) {
    return { id: i + 1, name: r[0], company: r[1], stage: r[2], value: r[3], branch_id: r[4], territory: r[5],
      customer_group: r[6], business_line: r[7], owner: r[8], created_at: ago(r[9]), updated_at: ago(r[10]), active: r[11],
      phone: '0900 000 ' + String(100 + i), customer_type: r[6] === 'B2C Retail' ? 'فرد' : 'شركة', contact_person: null,
      email: null, address: null, tax_id: null };
  });
  var NOTIFS = [
    { id: 1, lead_id: 1, body: 'عميل جديد: متجر الأمل', is_read: false, created_at: ago(0.1) },
    { id: 2, lead_id: 4, body: 'تم تحديث مرحلة سوبرماركت النخيل إلى تفاوض', is_read: false, created_at: ago(0.5) },
    { id: 3, lead_id: 5, body: 'صفقة مربوحة: شركة البحر', is_read: true, created_at: ago(6) }
  ];

  function embed(table, r) {
    var o = Object.assign({}, r);
    if (table === 'leads') {
      var p = prof(r.owner); o.profiles = p ? { full_name: p.full_name } : null;
      o.lead_notes = [{ count: NOTES.filter(function (n) { return n[0] === r.id; }).length }];
    }
    return o;
  }
  function rows(table) {
    if (table === 'branches') return BRANCHES.slice();
    if (table === 'profiles') return PROFILES.slice();
    if (table === 'leads') return LEADS.map(function (l) { return embed('leads', l); });
    if (table === 'notifications') return NOTIFS;
    if (table === 'lead_notes') return NOTES.map(function (n, i) {
      var p = prof(n[1]); return { id: i + 1, lead_id: n[0], body: n[2], created_at: ago(n[3]), profiles: p ? { full_name: p.full_name } : null };
    });
    return [];
  }

  function Q(table) {
    var self = this;
    self.table = table; self.rows = rows(table); self.err = null; self.one = false; self.upd = null;
    self.proxy = new Proxy(self, { get: function (t, k) { return (k in t) ? t[k] : function () { return self.proxy; }; } });
    return self.proxy;
  }
  var P = Q.prototype;
  var chain = function (n, f) { P[n] = function () { f.apply(this, arguments); return this.proxy; }; };
  chain('select', function () {});
  chain('eq', function (c, v) { this.rows = this.rows.filter(function (r) { return String(r[c]) === String(v); }); });
  chain('is', function (c, v) { this.rows = this.rows.filter(function (r) { return (r[c] === undefined ? null : r[c]) === v; }); });
  chain('order', function (c, o) { var asc = !(o && o.ascending === false); this.rows.sort(function (a, b) { return (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1); }); });
  chain('limit', function (n) { this.rows = this.rows.slice(0, n); });
  chain('range', function (a, b) { this.rows = this.rows.slice(a, b + 1); });
  chain('single', function () { this.one = true; });
  chain('maybeSingle', function () { this.one = true; });
  chain('insert', function () { this.err = DENY; });
  chain('delete', function () { this.err = DENY; });
  chain('upsert', function () { this.err = DENY; });
  chain('update', function (v) {
    if (this.table === 'notifications') this.upd = v; else this.err = DENY;   // حالة "مقروء" فقط، تُمسح عند التحديث
  });
  P.then = function (ok, no) {
    var res;
    if (this.err) res = { data: null, error: this.err };
    else if (this.upd) { var u = this.upd; this.rows.forEach(function (r) { Object.assign(r, u); }); res = { data: null, error: null }; }
    else if (this.one) res = this.rows[0] ? { data: this.rows[0], error: null } : { data: null, error: { message: 'not found' } };
    else res = { data: this.rows, error: null };
    return Promise.resolve(res).then(ok, no);
  };

  var signedIn = true, listeners = [];
  var session = function () { return signedIn ? { user: { id: 'u-admin', email: 'demo@example.com' } } : null; };
  var client = {
    from: function (t) { return new Q(t); },
    rpc: function () { return Promise.resolve({ data: null, error: DENY }); },
    functions: { invoke: function () {
      return Promise.resolve({ data: null, error: { message: DENY.message, context: { json: function () { return Promise.resolve({ error: 'demo', detail: 'نسخة عرض' }); } } } });
    } },
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: session() }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: session() && session().user }, error: null }); },
      onAuthStateChange: function (cb) { listeners.push(cb); return { data: { subscription: { unsubscribe: function () {} } } }; },
      signInWithPassword: function () { signedIn = true; return Promise.resolve({ data: { session: session() }, error: null }); },
      signOut: function () { signedIn = false; listeners.forEach(function (f) { f('SIGNED_OUT'); }); return Promise.resolve({ error: null }); },
      updateUser: function () { return Promise.resolve({ data: null, error: DENY }); }
    }
  };
  window.supabase = { createClient: function () { return client; } };

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('div');
    b.setAttribute('role', 'note');
    b.style.cssText = 'background:#fff7d6;color:#5b4300;border-bottom:1px solid #e6d28a;padding:8px 14px;font:600 13px/1.6 Tajawal,system-ui,sans-serif;text-align:center';
    b.innerHTML = 'نسخة عرض للتصفح فقط ببيانات تجريبية: لا يتم حفظ أو تعديل أي شيء. <a href="../index.html#erp-designs" style="color:#8a5a00;text-decoration:underline">العودة إلى البورتفوليو</a>';
    document.body.insertBefore(b, document.body.firstChild);
    var e = document.getElementById('email'), p = document.getElementById('pass');
    if (e) e.value = 'demo@example.com'; if (p) p.value = 'demo';
  });
})();
