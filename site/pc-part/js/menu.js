// Side menu ("القائمة الرئيسية"): a hamburger button + a drawer with all the shortcuts.
// It only adds new elements; it does not change the page's own styles.
(function () {
  const ITEMS = [
    ['طلباتي', 'orders.html', 'M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0'],
    ['الرسائل', 'messages.html', 'M3 6h18v12H3zM3 7l9 7 9-7'],
    ['خدمة العملاء', 'support.html', 'M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v5H4zM17 13h3v5h-3zM20 18c0 2-2 3-5 3'],
    ['مقارنة الأجهزة', 'compare.html', 'M3 5h7v14H3zM14 5h7v14h-7zM6 9h1M17 9h1'],
    ['من نحن', 'about.html', 'M4 6h16M4 11h16M4 16h10'],
    ['تفقد حالة كفالتك', 'warranty-check.html', 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5'],
    ['تواصل معنا', 'about.html#contact', 'M21 3L10 14M21 3l-7 18-4-7-7-4z'],
    ['منصاتنا', 'platforms.html', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
    ['أسئلة شائعة', 'faq.html', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.400-1 .900-1 1.700M12 17h.01'],
    ['أسعار العملات', 'currency.html', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.500 9c-.500-1-1.500-1.500-2.500-1.500-1.500 0-2.500.800-2.500 2s1 1.700 2.500 2 2.500.800 2.500 2-1 2-2.500 2c-1 0-2-.500-2.500-1.500M12 6v1.500M12 16.500V18']
  ];
  const INVITE_PATH = 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.600 13.500l6.800 4M15.400 6.500l-6.800 4';
  const CHEV = 'M15 6l-6 6 6 6';

  const css = `
.pcm-btn{position:relative;width:46px;height:46px;border:1px solid transparent;border-radius:12px;background:transparent;color:var(--title,#F4EFE6);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none}
.pcm-btn:hover{background:var(--card-2,#1D1A17);color:var(--ember-light,#FF9A3B)}
.pcm-btn.solo{border-color:#3A332D}
.pcm-btn svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.pcm-bd{position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:900;opacity:0;pointer-events:none;transition:opacity .2s}
.pcm-bd.on{opacity:1;pointer-events:auto}
.pcm-dr{position:fixed;top:0;bottom:0;inset-inline-start:0;width:min(330px,88vw);background:var(--card,#141210);border-inline-end:1px solid var(--line,#2B2622);
  z-index:901;display:flex;flex-direction:column;transform:translateX(100%);visibility:hidden;transition:transform .22s,visibility .22s;font-family:"IBM Plex Sans Arabic",Tahoma,Arial,sans-serif;color:var(--text,#E6E0D5)}
html[dir="ltr"] .pcm-dr,.pcm-ltr .pcm-dr{transform:translateX(-100%)}
.pcm-dr.on{transform:none;visibility:visible}
.pcm-hd{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 18px;border-bottom:1px solid var(--line,#2B2622)}
.pcm-hd strong{display:block;font-size:20px;color:var(--title,#F4EFE6);line-height:1.3}
.pcm-hd small{display:block;font-size:13px;color:var(--muted,#978B7E)}
.pcm-x{min-width:44px;min-height:44px;border:1px solid var(--line,#2B2622);border-radius:12px;background:transparent;color:var(--title,#F4EFE6);cursor:pointer;font-size:18px}
.pcm-x:hover{border-color:var(--ember,#F25C0A)}
.pcm-ls{margin:0;padding:6px 0;list-style:none;overflow-y:auto;flex:1}
.pcm-ls a,.pcm-ls button{width:100%;min-height:54px;padding:0 18px;display:flex;align-items:center;gap:14px;border:0;border-bottom:1px solid var(--line,#2B2622);background:transparent;color:var(--text,#E6E0D5);text-decoration:none;cursor:pointer;font:inherit;font-size:16px;text-align:start}
.pcm-ls a:hover,.pcm-ls button:hover{background:var(--card-2,#1D1A17);color:var(--ember-light,#FF9A3B)}
.pcm-ls svg{width:22px;height:22px;fill:none;stroke:var(--ember,#F25C0A);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
.pcm-ls .ch{margin-inline-start:auto;width:16px;height:16px;stroke:var(--muted,#978B7E)}
.pcm-note{margin:0;padding:10px 18px;font-size:14px;color:var(--ember-light,#FF9A3B);min-height:20px}
@media (prefers-reduced-motion:reduce){.pcm-dr,.pcm-bd{transition:none}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const NS = 'http://www.w3.org/2000/svg';
  const svg = (...paths) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    paths.forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }); return s; };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  let drawer, backdrop, opener, note;
  function build() {
    backdrop = el('div', 'pcm-bd'); backdrop.addEventListener('click', close);
    drawer = el('nav', 'pcm-dr'); drawer.id = 'pcmDrawer'; drawer.setAttribute('aria-label', 'القائمة الرئيسية');
    const hd = el('div', 'pcm-hd'); const t = el('div'); t.append(el('strong', '', 'القائمة الرئيسية'), el('small', '', 'PC Part · متجر قطع الكمبيوتر'));
    const x = el('button', 'pcm-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'إغلاق القائمة'); x.addEventListener('click', close);
    hd.append(t, x);
    const ul = el('ul', 'pcm-ls');
    ITEMS.forEach(([label, href, path]) => {
      const li = el('li'); const a = el('a'); a.href = href;
      if (location.pathname.endsWith('/' + href) || location.pathname.endsWith(href.split('#')[0]) && !href.includes('#')) a.setAttribute('aria-current', 'page');
      a.append(svg(path), el('span', '', label)); const c = svg(CHEV); c.setAttribute('class', 'ch'); a.append(c);
      li.append(a); ul.append(li);
    });
    // invite a friend = share the site link
    const li = el('li'); const inv = el('button'); inv.type = 'button';
    inv.append(svg(INVITE_PATH), el('span', '', 'دعوة صديق')); const c2 = svg(CHEV); c2.setAttribute('class', 'ch'); inv.append(c2);
    inv.addEventListener('click', async () => {
      const url = new URL('index.html', location.href).href;
      try {
        if (navigator.share) { await navigator.share({ title: 'PC Part', text: 'متجر PC Part لقطع الكمبيوتر', url }); return; }
        await navigator.clipboard.writeText(url); note.textContent = 'تم نسخ رابط المتجر. أرسله لصديقك.';
      } catch (e) { if (e && e.name !== 'AbortError') note.textContent = 'انسخ الرابط من شريط العنوان.'; }
    });
    li.append(inv); ul.append(li);
    note = el('p', 'pcm-note'); note.setAttribute('role', 'status');
    drawer.append(hd, ul, note);
    document.body.append(backdrop, drawer);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('on')) close(); });
  }
  function open(from) {
    if (!drawer) build();
    opener = from || null; note.textContent = '';
    backdrop.classList.add('on'); drawer.classList.add('on');
    const first = drawer.querySelector('a, button'); if (first) first.focus();
    if (opener) opener.setAttribute('aria-expanded', 'true');
  }
  function close() {
    if (!drawer) return;
    backdrop.classList.remove('on'); drawer.classList.remove('on');
    if (opener) { opener.setAttribute('aria-expanded', 'false'); opener.focus(); }
  }

  function mount() {
    const b = el('button', 'pcm-btn'); b.type = 'button'; b.setAttribute('aria-label', 'القائمة الرئيسية'); b.title = 'القائمة الرئيسية';
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'pcmDrawer');
    b.append(svg('M4 7h16M4 12h16M4 17h16'));
    b.addEventListener('click', () => open(b));
    const hdr = document.querySelector('.hdr');
    if (hdr && hdr.closest('header')) { hdr.append(b); return; }          // store pages: next to the cart / account icons
    const bar = document.querySelector('header .bar');
    if (bar) { b.classList.add('solo'); bar.append(b); return; }          // simple pages: end of the header bar
    b.classList.add('solo'); b.style.cssText = 'position:fixed;top:12px;inset-inline-end:12px;z-index:800;background:var(--card,#141210)';
    document.body.append(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.PCMenu = { open, close };
})();
