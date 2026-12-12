/* PC Part: orange footer shared by all store pages.
   Add one line before </body> on each page that should have it:
   <script src="js/footer.js" defer></script>
   It replaces the page's old <footer> (or adds one if there is none).
   Reads WHATSAPP_NUMBER (and optionally CONTACT_EMAIL) from js/config.js.
   Built with DOM calls and textContent only (no HTML strings). */
(function () {
  'use strict';

  const CSS = `
.pf{background:var(--ember,#F25C0A);color:#0A0A0A;padding:0;border:0;font-size:16px;line-height:1.6}
.pf-in{max-width:none;margin:0;padding:40px 40px 28px;display:grid;grid-template-columns:1fr 300px 1fr;gap:48px;align-items:start}
.pf-brand{justify-self:start;max-width:380px}
.pf-pay{justify-self:end;max-width:380px}
.pf-links{justify-self:center}
.pf-logo{font-size:38px;font-weight:700;line-height:1.1;color:#fff;margin:0 0 10px}
.pf-brand,.pf-pay{padding-inline:8px}
.pf-brand p,.pf-pay p{margin:0 0 10px;font-size:16px;color:#0A0A0A}
.pf-links{display:flex;flex-direction:column;gap:12px;width:100%;max-width:300px;margin-inline:auto}
.pf-btn{display:flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:12px;
  background:#fff;color:#0A0A0A;font-weight:700;font-size:16px;text-decoration:none;box-shadow:0 2px 0 rgba(0,0,0,.18)}
.pf-btn:hover{background:#0A0A0A;color:#fff}
.pf a:focus-visible{outline:3px solid #0A0A0A;outline-offset:3px}
.pf-chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
.pf-chip{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;background:#fff;color:#0A0A0A;font-weight:500;text-decoration:none}
a.pf-chip:hover{background:#0A0A0A;color:#fff}
.pf-bottom{border-top:1px solid rgba(10,10,10,.25);text-align:center;padding:14px 20px;font-size:14px;color:#0A0A0A}
@media (max-width:820px){.pf-brand,.pf-pay{justify-self:center}}
@media (max-width:820px){.pf-in{grid-template-columns:1fr;gap:36px;text-align:center;padding-top:32px}.pf-chips{justify-content:center}}
@media (prefers-reduced-motion:no-preference){.pf-btn,a.pf-chip{transition:background .18s,color .18s}}
`;

  function make(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function build(cfg) {
    cfg = cfg || {};
    const wa = /^\d{8,15}$/.test(String(cfg.WHATSAPP_NUMBER || '')) ? String(cfg.WHATSAPP_NUMBER) : null;
    const mail = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(String(cfg.CONTACT_EMAIL || '')) ? String(cfg.CONTACT_EMAIL) : null;
    const waHref = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent('السلام عليكم، عندي استفسار بخصوص قطعة من متجر PC Part.') : null;

    if (!document.getElementById('pfStyle')) {
      const st = make('style');
      st.id = 'pfStyle';
      st.textContent = CSS;
      document.head.append(st);
    }

    const f = make('footer', 'pf');
    f.id = 'siteFooter';

    // right column: brand
    const brand = make('div', 'pf-brand');
    brand.append(make('div', 'pf-logo', 'PC Part'), make('p', '', 'متجر قطع الكمبيوتر'), make('p', '', 'مشروع تجريبي: المنتجات والأسعار أمثلة توضيحية.'));

    // middle column: white buttons
    const links = make('nav', 'pf-links');
    links.setAttribute('aria-label', 'روابط المتجر');
    const addBtn = function (label, href, external) {
      const a = make('a', 'pf-btn', label);
      a.href = href;
      if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      links.append(a);
    };
    addBtn('من نحن', 'about.html');
    addBtn('الضمان والاسترجاع', 'warranty-returns.html');
    if (mail) addBtn('تواصل معنا', 'mailto:' + mail);
    else if (waHref) addBtn('تواصل معنا', waHref, true);   // until CONTACT_EMAIL is set in config.js
    if (waHref) addBtn('واتساب', waHref, true);

    // left column: payment and shipping
    const pay = make('div', 'pf-pay');
    pay.append(make('p', '', 'الدفع عند الاستلام فقط. ما في دفع إلكتروني ولا بيانات بطاقات.'));
    const chips = make('div', 'pf-chips');
    const cod = make('span', 'pf-chip', 'الدفع عند الاستلام');
    const ship = make('a', 'pf-chip', 'الشحن والتوصيل');
    ship.href = 'shipping-delivery.html';
    chips.append(cod, ship);
    pay.append(chips);

    const inner = make('div', 'pf-in');
    inner.append(brand, links, pay);
    const bottom = make('div', 'pf-bottom');
    const brandTxt = make('bdi', '', '© 2026 PC Part');   // bdi keeps the English part in its own direction
    bottom.append(brandTxt, ' · جميع الحقوق محفوظة لمشروع تجريبي.');
    f.append(inner, bottom);

    const old = document.querySelector('footer');
    if (old) old.replaceWith(f); else document.body.append(f);
  }

  if (window.LABPART_CONFIG) {
    build(window.LABPART_CONFIG);
  } else {
    const s = document.createElement('script');
    s.src = 'js/config.js';
    s.onload = function () { build(window.LABPART_CONFIG); };
    s.onerror = function () { build({}); };
    document.head.append(s);
  }
})();
