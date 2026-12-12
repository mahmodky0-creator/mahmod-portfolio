// Shared Supabase client for the extra pages (messages, support, compare, ...).
// Usage: const db = await PCDB.get();   // null if the library could not load
(function () {
  const cfg = window.LABPART_CONFIG || null;
  let pending = null;
  const load = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(src);
    document.head.append(s);
  });
  async function create() {
    if (!cfg) return null;
    for (const src of ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
                       'https://unpkg.com/@supabase/supabase-js@2.45.4/dist/umd/supabase.js']) {
      if (window.supabase) break;
      try { await load(src); } catch (e) { console.warn('Could not load', e); }
    }
    if (!window.supabase) return null;
    return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  }
  window.PCDB = { cfg, get: () => (pending = pending || create()) };
})();
