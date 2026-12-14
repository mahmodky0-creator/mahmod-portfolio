// النسخ الاحتياطي (للمدير العام): قائمة النسخ + تنزيل نسخة جديدة لحفظها خارج هذا الجهاز
import { h, api, flash, card, table, fmtTime } from '../lib.js';

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

export async function download() {
  const res = await fetch('/api/admin/backups/download', { credentials: 'same-origin' });
  if (!res.ok) { let m = 'تعذّر تنزيل النسخة'; try { m = (await res.json()).error || m; } catch { /* ملف */ } throw new Error(m); }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'crm-backup.db';
  const url = URL.createObjectURL(await res.blob());
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return name;
}

export async function viewBackup(main) {
  const { backups, newest } = await api('GET', '/api/admin/backups');
  const ageH = newest ? (Date.now() - new Date(newest).getTime()) / 3600000 : null;
  const stale = ageH === null || ageH > 36;

  main.append(card('النسخ الاحتياطي',
    stale && h('p', { class: 'flash err' }, ageH === null ? 'لا توجد أي نسخة احتياطية بعد.' : `آخر نسخة قبل ${Math.round(ageH)} ساعة. تحقق أن النظام يعمل وأن القرص غير ممتلئ.`),
    h('p', { class: 'muted' }, 'النظام ينسخ تلقائياً كل يوم داخل مجلد data/backups. هذا لا يكفي لوحده: إن تلف الجهاز تضيع النسخ معه. نزّل نسخة دورياً (مثلاً أسبوعياً) واحفظها على فلاشة أو جهاز آخر أو حساب سحابي خاص.'),
    h('p', { class: 'muted' }, 'تحذير: الملف يحوي كل بيانات الشركة وبصمات كلمات السر. لا ترسله ولا ترفعه إلا لمكان آمن وخاص.'),
    h('button', { class: 'primary', onclick: async (e) => {
      e.target.disabled = true;
      try { flash(`نُزّلت النسخة ${await download()}`, 'ok'); } catch (err) { flash(err.message); } finally { e.target.disabled = false; }
    } }, 'تنزيل نسخة جديدة الآن'),
    h('p', { class: 'muted' }, 'الاسترجاع: أوقف النظام، ثم انسخ ملف النسخة فوق data/crm.db باسم crm.db، وشغّل النظام.')));

  main.append(card('النسخ المحفوظة على الخادم',
    table(['الملف', 'الحجم', 'الوقت'], backups.map((b) => h('tr', {},
      h('td', {}, b.name), h('td', {}, kb(b.size)), h('td', {}, fmtTime(b.modified.slice(0, 19).replace('T', ' '))))))));
}
