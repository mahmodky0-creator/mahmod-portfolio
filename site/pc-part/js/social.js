// Like / comment / share row for a product card or product page.
// Usage: PCSocial.setup(db)  once, then  PCSocial.bar(product)  -> element
// All writes go through database functions (toggle_like, add_comment) that check login + rate limits.
(function () {
  const css = `
.pcs{display:flex;gap:6px;margin-top:12px;position:relative;container-type:inline-size;max-width:100%}
.pcs button{flex:1 1 0;min-width:0;min-height:44px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;overflow:hidden;
  border:1px solid var(--line,#2B2622);border-radius:12px;background:var(--card-2,#1D1A17);color:var(--text,#E6E0D5);
  cursor:pointer;font-size:14px;font-weight:500;font-family:inherit;transition:border-color .18s,color .18s}
.pcs button:hover{border-color:var(--ember,#F25C0A);color:var(--ember-light,#FF9A3B)}
.pcs button[aria-pressed="true"]{border-color:var(--ember,#F25C0A);color:var(--ember-light,#FF9A3B)}
.pcs button[aria-pressed="true"] svg{fill:var(--ember,#F25C0A)}
.pcs svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.pcs .lbl{overflow:hidden;text-overflow:ellipsis}
@container (max-width:290px){.pcs .lbl{display:none}.pcs button{gap:6px;padding:0 4px}}
.pcs .n{font-variant-numeric:tabular-nums;color:var(--muted,#978B7E);font-size:13px}
.pcs-note{position:absolute;inset-inline:0;bottom:calc(100% + 6px);padding:8px 12px;border-radius:10px;background:var(--card,#141210);
  border:1px solid var(--ember-deep,#7A2D06);color:var(--title,#F4EFE6);font-size:13px;text-align:center;z-index:5}
.pcs-note a{color:var(--ember-light,#FF9A3B)}
dialog.pcs-dlg{width:min(520px,calc(100vw - 24px));max-height:calc(100vh - 40px);padding:0;border:1px solid var(--line,#2B2622);
  border-radius:20px;background:var(--card,#141210);color:var(--text,#E6E0D5);font-family:inherit}
dialog.pcs-dlg::backdrop{background:rgba(0,0,0,.7)}
.pcs-dlg .hd{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 18px;border-bottom:1px solid var(--line,#2B2622)}
.pcs-dlg h3{margin:0;font-size:18px;color:var(--title,#F4EFE6)}
.pcs-dlg .x{min-height:40px;min-width:40px;border:1px solid var(--line,#2B2622);border-radius:10px;background:transparent;color:var(--title,#F4EFE6);cursor:pointer;font-size:18px}
.pcs-dlg .list{padding:12px 18px;max-height:46vh;overflow-y:auto;display:grid;gap:10px}
.pcs-dlg .c{padding:10px 12px;border:1px solid var(--line,#2B2622);border-radius:12px;background:var(--card-2,#1D1A17)}
.pcs-dlg .c b{color:var(--title,#F4EFE6)}
.pcs-dlg .c small{color:var(--muted,#978B7E);margin-inline-start:8px}
.pcs-dlg .c p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.pcs-dlg .c .del{margin-top:6px;min-height:36px;padding:0 12px;border:1px solid var(--line,#2B2622);border-radius:10px;background:transparent;color:var(--err,#FF7A66);cursor:pointer;font-size:13px}
.pcs-dlg form{padding:12px 18px 16px;border-top:1px solid var(--line,#2B2622);display:grid;gap:8px}
.pcs-dlg textarea{width:100%;min-height:80px;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#2B2622);background:var(--card-2,#1D1A17);color:var(--text,#E6E0D5);font:inherit;resize:vertical}
.pcs-dlg textarea:focus{border-color:var(--ember,#F25C0A);outline:none}
.pcs-dlg .send{min-height:46px;border:0;border-radius:12px;background:var(--ember,#F25C0A);color:var(--on-ember,#0A0A0A);font-weight:700;cursor:pointer;font-family:inherit;font-size:15px}
.pcs-dlg .send:disabled{opacity:.6;cursor:wait}
.pcs-dlg .st{margin:0;min-height:20px;font-size:14px;color:var(--err,#FF7A66)}
.pcs-dlg .need{padding:14px 18px 18px;border-top:1px solid var(--line,#2B2622);display:grid;gap:10px;text-align:center}
.pcs-dlg .need p{margin:0;color:var(--title,#F4EFE6)}
.pcs-dlg .need a{min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:12px;background:var(--ember,#F25C0A);color:var(--on-ember,#0A0A0A);font-weight:700;text-decoration:none;font-size:15px}
.pcs-dlg .st.ok{color:var(--ember-light,#FF9A3B)}
.pcs-dlg .opts{padding:14px 18px 6px;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pcs-dlg .opts a,.pcs-dlg .opts button{min-height:48px;display:flex;align-items:center;justify-content:center;border:1px solid var(--line,#2B2622);border-radius:12px;background:var(--card-2,#1D1A17);color:var(--text,#E6E0D5);font:inherit;font-weight:500;text-decoration:none;cursor:pointer}
.pcs-dlg .opts a:hover,.pcs-dlg .opts button:hover{border-color:var(--ember,#F25C0A);color:var(--ember-light,#FF9A3B)}
.pcs-dlg input.lnk{display:block;width:calc(100% - 36px);margin:8px 18px 4px;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#2B2622);background:var(--card-2,#1D1A17);color:var(--text,#E6E0D5);font:inherit;font-size:13px;direction:ltr;text-align:left}
.pcs-dlg .shst{margin:0;padding:6px 18px 16px;min-height:28px;font-size:14px;color:var(--ember-light,#FF9A3B)}
.pcs-dlg .empty{margin:0;color:var(--muted,#978B7E);text-align:center;padding:10px 0}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const ICON = {
    heart: 'M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.700 3.900 4.500 7.200 4.500c1.900 0 3.500 1 4.800 2.800 1.300-1.800 2.900-2.800 4.800-2.800 3.300 0 5.500 3.200 4.400 6.600-1.700 4.800-9.200 9.400-9.200 9.400z',
    chat: 'M21 12a8 8 0 0 1-11.600 7.100L4 20l1.100-4.400A8 8 0 1 1 21 12z',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13'
  };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svg = p => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', p); s.append(path); return s; };

  let db = null, session = null, counts = {}, mine = new Set(), ready = null;
  const bars = new Set();                      // live bars, so counts refresh everywhere

  function paint() {
    bars.forEach(b => {
      const c = counts[b.pid] || { likes: 0, comments: 0 };
      b.likeN.textContent = String(c.likes); b.comN.textContent = String(c.comments);
      const on = mine.has(b.pid);
      b.like.setAttribute('aria-pressed', String(on));
      b.likeT.textContent = on ? 'أعجبني' : 'إعجاب';
    });
  }
  async function refresh() {
    try {
      const { data } = await db.rpc('product_social');
      counts = {}; (data || []).forEach(r => { counts[r.product_id] = { likes: r.likes, comments: r.comments }; });
      mine = new Set();
      if (session) {
        const { data: l } = await db.from('product_likes').select('product_id');
        (l || []).forEach(r => mine.add(r.product_id));
      }
    } catch (e) { console.warn(e); }
    paint();
  }
  function setup(client) {
    if (ready) return ready;
    db = client;
    ready = (async () => {
      try { const { data } = await db.auth.getSession(); session = data.session; } catch (e) { console.warn(e); }
      db.auth.onAuthStateChange((_e, s) => { session = s; refresh(); });
      await refresh();
    })();
    return ready;
  }

  function loginNote(host) {
    const old = host.querySelector('.pcs-note'); if (old) old.remove();
    const n = el('div', 'pcs-note'); n.setAttribute('role', 'status');
    n.append('سجّل دخولك أولاً. ');
    const a = el('a', '', 'تسجيل الدخول'); a.href = 'login.html?next=index.html'; n.append(a);
    host.append(n); setTimeout(() => n.remove(), 4000);
  }
  function flash(host, text) {
    const old = host.querySelector('.pcs-note'); if (old) old.remove();
    const n = el('div', 'pcs-note', text); n.setAttribute('role', 'status'); host.append(n); setTimeout(() => n.remove(), 2500);
  }

  // ---------- comments dialog (one shared dialog) ----------
  let dlg = null, cur = null;
  function ensureDialog() {
    if (dlg) return dlg;
    dlg = el('dialog', 'pcs-dlg'); dlg.setAttribute('aria-labelledby', 'pcsTitle');
    const hd = el('div', 'hd'); const h = el('h3', '', ''); h.id = 'pcsTitle';
    const x = el('button', 'x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'إغلاق'); x.addEventListener('click', () => dlg.close());
    hd.append(h, x);
    const list = el('div', 'list'); list.setAttribute('aria-live', 'polite');
    const form = el('form'); form.noValidate = true;
    const ta = el('textarea'); ta.maxLength = 500; ta.placeholder = 'اكتب تعليقك...'; ta.setAttribute('aria-label', 'تعليقك');
    const send = el('button', 'send', 'إرسال التعليق'); send.type = 'submit';
    const msg = el('p', 'st'); msg.setAttribute('role', 'status');
    form.append(ta, send, msg);
    const need = el('div', 'need');
    const needA = el('a', '', 'تسجيل الدخول'); needA.href = 'login.html?next=index.html';
    need.append(el('p', '', 'سجّل دخولك لتتمكن من كتابة تعليق.'), needA);
    dlg.append(hd, list, form, need);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.refs = { h, list, form, need, ta, send, msg };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = ta.value.trim();
      msg.className = 'st'; msg.textContent = '';
      if (!session) { msg.textContent = 'سجّل دخولك أولاً لتكتب تعليقاً.'; return; }
      if (!body) { msg.textContent = 'اكتب تعليقك أولاً.'; return; }
      send.disabled = true;
      const { error } = await db.rpc('add_comment', { p_product_id: cur.id, p_body: body });
      send.disabled = false;
      if (error) {
        console.error(error);
        msg.textContent = /rate limit/i.test(error.message) ? 'أرسلت تعليقات كثيرة. حاول بعد شوي.' : 'تعذر إرسال التعليق. حاول من جديد.';
        return;
      }
      ta.value = ''; msg.className = 'st ok'; msg.textContent = 'تم نشر تعليقك.';
      await loadComments(); refresh();
    });
    document.body.append(dlg);
    return dlg;
  }
  async function loadComments() {
    const { list } = dlg.refs;
    list.replaceChildren(el('p', 'empty', 'جاري التحميل...'));
    const { data, error } = await db.from('product_comments').select('id,user_id,author_name,body,created_at')
      .eq('product_id', cur.id).eq('is_hidden', false).order('created_at', { ascending: false }).limit(50);
    if (error) { console.error(error); list.replaceChildren(el('p', 'empty', 'تعذر تحميل التعليقات.')); return; }
    if (!data.length) { list.replaceChildren(el('p', 'empty', 'لا يوجد تعليقات بعد. كن أول من يعلّق.')); return; }
    list.replaceChildren(...data.map(c => {
      const d = el('div', 'c'); const top = el('div');
      top.append(el('b', '', c.author_name), el('small', '', new Date(c.created_at).toLocaleDateString('ar')));
      d.append(top, el('p', '', c.body));
      if (session && c.user_id === session.user.id) {
        const del = el('button', 'del', 'حذف تعليقي'); del.type = 'button';
        del.addEventListener('click', async () => {
          del.disabled = true;
          const { error: e2 } = await db.from('product_comments').delete().eq('id', c.id);
          if (e2) { console.error(e2); del.disabled = false; return; }
          await loadComments(); refresh();
        });
        d.append(del);
      }
      return d;
    }));
  }
  function openComments(p, opener) {
    ensureDialog(); cur = p;
    const r = dlg.refs;
    r.h.textContent = 'تعليقات: ' + p.name; r.msg.textContent = ''; r.msg.className = 'st';
    r.ta.disabled = !session; r.send.disabled = false;
    r.ta.placeholder = 'اكتب تعليقك...';
    r.form.style.display = session ? '' : 'none';   // الزائر بيشوف التعليقات، بس لازم يسجّل دخول ليكتب
    r.need.style.display = session ? 'none' : '';
    dlg.addEventListener('close', () => { if (opener) opener.focus(); }, { once: true });
    dlg.showModal(); loadComments();
  }

  // ---------- share window (own panel: does not depend on the phone's native share sheet) ----------
  let sdlg = null;
  function ensureShare() {
    if (sdlg) return sdlg;
    sdlg = el('dialog', 'pcs-dlg'); sdlg.setAttribute('aria-labelledby', 'pcsShTitle');
    const hd = el('div', 'hd'); const h = el('h3', '', 'مشاركة المنتج'); h.id = 'pcsShTitle';
    const x = el('button', 'x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'إغلاق'); x.addEventListener('click', () => sdlg.close());
    hd.append(h, x);
    const opts = el('div', 'opts');
    const wa = el('a', '', 'واتساب'), tg = el('a', '', 'تيليغرام'), fb = el('a', '', 'فيسبوك');
    [wa, tg, fb].forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    const cp = el('button', '', 'نسخ الرابط'); cp.type = 'button';
    opts.append(wa, tg, fb, cp);
    const inp = el('input', 'lnk'); inp.readOnly = true; inp.setAttribute('aria-label', 'رابط المنتج');
    inp.addEventListener('focus', () => inp.select());
    const st = el('p', 'shst'); st.setAttribute('role', 'status');
    sdlg.append(hd, opts, inp, st);
    sdlg.addEventListener('click', e => { if (e.target === sdlg) sdlg.close(); });
    cp.addEventListener('click', async () => {
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(inp.value); ok = true; } } catch (e) { /* fall through */ }
      if (!ok) { try { inp.focus(); inp.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; } }
      st.textContent = ok ? 'تم نسخ الرابط.' : 'حدّد الرابط بالأعلى وانسخه يدوياً.';
    });
    sdlg.refs = { wa, tg, fb, inp, st };
    document.body.append(sdlg);
    return sdlg;
  }
  function openShare(p, opener) {
    ensureShare();
    const url = new URL('product.html?id=' + encodeURIComponent(p.id), location.href).href;
    const r = sdlg.refs, u = encodeURIComponent(url), t = encodeURIComponent(p.name);
    r.wa.href = 'https://wa.me/?text=' + encodeURIComponent(p.name + ' - ' + url);
    r.tg.href = 'https://t.me/share/url?url=' + u + '&text=' + t;
    r.fb.href = 'https://www.facebook.com/sharer/sharer.php?u=' + u;
    r.inp.value = url; r.st.textContent = '';
    sdlg.addEventListener('close', () => { if (opener) opener.focus(); }, { once: true });
    sdlg.showModal();
  }

  // ---------- the bar ----------
  function bar(p) {
    const box = el('div', 'pcs'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'تفاعل مع ' + p.name);
    const like = el('button'); like.type = 'button'; like.setAttribute('aria-pressed', 'false');
    const likeT = el('span', 'lbl', 'إعجاب'), likeN = el('span', 'n', '0');
    like.append(svg(ICON.heart), likeT, likeN);
    const com = el('button'); com.type = 'button';
    const comN = el('span', 'n', '0');
    com.append(svg(ICON.chat), el('span', 'lbl', 'تعليق'), comN);
    const sh = el('button'); sh.type = 'button'; sh.append(svg(ICON.share), el('span', 'lbl', 'مشاركة'));

    like.addEventListener('click', async () => {
      if (!db) return;
      if (!session) { loginNote(box); return; }
      like.disabled = true;
      const { data, error } = await db.rpc('toggle_like', { p_product_id: p.id });
      like.disabled = false;
      if (error) { console.error(error); flash(box, 'تعذر تنفيذ الإعجاب.'); return; }
      if (data.liked) mine.add(p.id); else mine.delete(p.id);
      counts[p.id] = Object.assign({ comments: 0 }, counts[p.id], { likes: data.likes });
      paint();
    });
    com.addEventListener('click', () => { if (db) openComments(p, com); });
    sh.addEventListener('click', () => openShare(p, sh));
    like.title = 'إعجاب'; like.setAttribute('aria-label', 'إعجاب');
    com.title = 'التعليقات'; com.setAttribute('aria-label', 'التعليقات');
    sh.title = 'مشاركة'; sh.setAttribute('aria-label', 'مشاركة');
    box.append(like, com, sh);
    const ref = { pid: p.id, like, likeT, likeN, comN };
    bars.add(ref);
    paint();
    return box;
  }
  // drop bars whose card was removed from the page (the grid is re-rendered often)
  setInterval(() => { bars.forEach(b => { if (!b.like.isConnected) bars.delete(b); }); }, 15000);

  window.PCSocial = { setup, bar };
})();
