/* PC Part: نسخة عرض للتصفح فقط.
   يستبدل مكتبة Supabase بعميل وهمي يقرأ من بيانات ثابتة ويرفض أي كتابة.
   لا يوجد اتصال بالشبكة ولا مفاتيح. */
(function () {
  'use strict';
  var DENY = { message: 'هذه نسخة عرض للتصفح فقط، التسجيل والطلبات والتعليقات غير مفعّلة.' };

  var CATS = ['بطاريات','كيبوردات','شاشات','شواحن','تخزين SSD','ذاكرة RAM','كروت الشاشة','المعالجات','سماعات','ماوس','كيسات','هاردات']
    .map(function (n, i) { return { id: i + 1, name: n }; });
  var cat = function (n) { return CATS.filter(function (c) { return c.name === n; })[0]; };

  var RAW = [
    ['BAT-HT03XL','بطاريات','بطارية HP HT03XL','بطارية بديلة لابتوب HP',{voltage:'11.55V',capacity:'41Wh',type:'Li-ion'},39,12,'images/battery-ht03xl.jpg'],
    ['KEY-IP330','كيبوردات','كيبورد Lenovo IdeaPad 330','عربي / إنجليزي',{size:'15.6-inch',layout:'Arabic/English',backlit:false},24,8,'images/keyboard.jpg'],
    ['SCR-156-FHD','شاشات','شاشة FHD IPS 15.6','شاشة بديلة 30-pin',{resolution:'1920x1080',connector:'eDP 30-pin',touch:false},59,5,'images/screen-156.jpg'],
    ['GPU-RTX5080-16GB','كروت الشاشة','كرت شاشة GeForce RTX 5080 16GB','كرت شاشة للألعاب والتصميم بذاكرة 16GB',{vram:'16GB GDDR7',chip:'GeForce RTX 5080'},1299,3,'images/gpu-rtx5080.jpg'],
    ['RAM-DDR5-32GB','ذاكرة RAM','ذاكرة RAM DDR5 سعة 32GB','طقم ذاكرة DDR5 بسعة إجمالية 32GB',{capacity:'32GB',type:'DDR5',kit:'2x16GB'},129,15,'images/ram-ddr5-32gb.jpg'],
    ['CPU-I7-14700-TRAY','المعالجات','معالج Intel Core i7-14700 (Tray)','معالج Intel من الجيل 14 بنسخة Tray (بدون علبة التغليف الأصلية)',{cores:'20 Cores (8P+12E)',threads:'28 Threads',turbo:'Up to 5.4GHz',socket:'LGA1700'},389,6,'images/cpu-i7-14700.jpg'],
    ['AUD-JBL-HEADSET','سماعات','سماعات JBL','سماعات رأس JBL سوداء',{brand:'JBL',type:'Over-ear',color:'Black'},59,10,'images/headphones-jbl.webp'],
    ['MSE-BLACKWEB-GAMING','ماوس','ماوس ألعاب Blackweb سلكي','ماوس ألعاب سلكي بأزرار جانبية وإضاءة',{brand:'Blackweb',type:'Gaming',connection:'Wired',color:'Black/Red'},19,20,'images/mouse-blackweb.jpg'],
    ['CASE-BLACK-GLASS','كيسات','كيس كمبيوتر أسود بزجاج جانبي','هيكل أسود بلوح زجاجي جانبي يظهر القطع الداخلية',{color:'أسود',panel:'زجاج جانبي'},79,4,'images/case-black.png'],
    ['CASE-WHITE-ARGB','كيسات','كيس كمبيوتر أبيض بزجاج ومراوح RGB','هيكل أبيض بزجاج أمامي وجانبي ومراوح بإضاءة ملوّنة',{color:'أبيض',panel:'زجاج أمامي وجانبي'},850,6,'images/case-white.png'],
    ['HDD-1TB','هاردات','هارد ديسك 1 تيرا','قرص تخزين بسعة 1 تيرا',{capacity:'1TB'},350,7,'images/hard-disk.webp']
  ];
  var base = Date.now();
  var PRODUCTS = RAW.map(function (r, i) {
    var c = cat(r[1]);
    return { id: i + 1, sku: r[0], category_id: c.id, categories: { name: c.name }, name: r[2], description: r[3],
      specs: r[4], price: r[5], stock_qty: r[6], reorder_level: 5, image_url: r[7], is_active: true,
      created_at: new Date(base - (RAW.length - i) * 3600e3).toISOString(), product_compatibility: [] };
  });
  var TABLES = { products: PRODUCTS, categories: CATS };

  function Q(table) {
    var self = this;
    self.rows = (TABLES[table] || []).slice();
    self.err = null; self.one = false;
    var proxy = new Proxy(self, { get: function (t, k) {
      if (k in t) return t[k];
      return function () { return proxy; };            // أي دالة غير معروفة: نتجاهلها
    }});
    self.proxy = proxy;
    return proxy;
  }
  var P = Q.prototype;
  function chain(name, fn) { P[name] = function () { fn.apply(this, arguments); return this.proxy; }; }
  chain('select', function () {});
  chain('eq', function (c, v) { this.rows = this.rows.filter(function (r) { return r[c] === v || String(r[c]) === String(v); }); });
  chain('neq', function (c, v) { this.rows = this.rows.filter(function (r) { return String(r[c]) !== String(v); }); });
  chain('in', function (c, vs) { var s = vs.map(String); this.rows = this.rows.filter(function (r) { return s.indexOf(String(r[c])) > -1; }); });
  chain('order', function (c, o) { var asc = !(o && o.ascending === false); this.rows.sort(function (a, b) { return (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1); }); });
  chain('limit', function (n) { this.rows = this.rows.slice(0, n); });
  chain('maybeSingle', function () { this.one = true; });
  chain('single', function () { this.one = true; });
  ['insert', 'update', 'delete', 'upsert'].forEach(function (m) { chain(m, function () { this.err = DENY; }); });
  P.then = function (ok, no) {
    var r = this.err ? { data: null, error: this.err } : { data: this.one ? (this.rows[0] || null) : this.rows, error: null };
    return Promise.resolve(r).then(ok, no);
  };

  var denied = function () { return Promise.resolve({ data: null, error: DENY }); };
  var client = {
    from: function (t) { return new Q(t); },
    rpc: function (name) { return name === 'product_social' ? Promise.resolve({ data: [], error: null }) : denied(); },
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: null }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: null }, error: null }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signOut: function () { return Promise.resolve({ error: null }); },
      signUp: denied, signInWithPassword: denied, signInWithOAuth: denied,
      resetPasswordForEmail: denied, updateUser: denied, exchangeCodeForSession: denied, setSession: denied
    },
    storage: { from: function () { return { upload: denied, getPublicUrl: function (p) { return { data: { publicUrl: p } }; } }; } },
    channel: function () { var c = { on: function () { return c; }, subscribe: function () { return c; } }; return c; },
    removeChannel: function () {}
  };
  window.supabase = { createClient: function () { return client; } };

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('div');
    b.id = 'demo-bar';
    b.setAttribute('role', 'note');
    b.style.cssText = 'background:#fff3e8;color:#7a2f00;border-bottom:1px solid #f0c9a8;padding:8px 14px;font:600 13px/1.6 Cairo,system-ui,sans-serif;text-align:center';
    b.innerHTML = 'نسخة عرض للتصفح فقط: لا تُحفظ فيها حسابات أو طلبات أو تعليقات. <a href="../index.html#portfolio" style="color:#d94f04;text-decoration:underline">العودة إلى البورتفوليو</a>';
    document.body.insertBefore(b, document.body.firstChild);
  });
})();
