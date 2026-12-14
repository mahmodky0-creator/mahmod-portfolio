// الفروع والمستخدمون وحسابي
import { h, api, field, flash, run, statusBadge, card, table, ROLE_LABELS, emptyNotice } from '../lib.js';

const GOVERNORATES = [
  'دمشق', 'ريف دمشق', 'حلب', 'حمص', 'حماة', 'اللاذقية', 'طرطوس',
  'إدلب', 'دير الزور', 'الرقة', 'الحسكة', 'درعا', 'السويداء', 'القنيطرة',
];

// ---------- الفروع ----------
export async function viewBranches(main, { me }) {
  const { branches } = await api('GET', '/api/branches');
  const isAdmin = me.role === 'admin';

  const rows = branches.map((b) =>
    h('tr', {},
      h('td', {}, String(b.id)),
      h('td', {}, b.name),
      h('td', {}, b.governorate),
      h('td', {}, b.phone || '—'),
      h('td', {}, statusBadge(b.is_active)),
      isAdmin && h('td', {},
        h('button', {
          class: 'link',
          onclick: () => run(() => api('PATCH', `/api/branches/${b.id}`, { is_active: !b.is_active })),
        }, b.is_active ? 'تعطيل' : 'تفعيل')))
  );

  main.append(card(isAdmin ? 'الفروع' : 'فرعي',
    table(['#', 'الفرع', 'المحافظة', 'الهاتف', 'الحالة', isAdmin && 'إجراءات'].filter(Boolean), rows)));

  if (isAdmin) {
    const name = h('input', { required: true });
    const gov = h('select', { required: true }, GOVERNORATES.map((g) => h('option', { value: g }, g)));
    const phone = h('input', {});
    main.append(card('إضافة فرع',
      h('form', {
        class: 'grid',
        onsubmit: (e) => {
          e.preventDefault();
          run(() => api('POST', '/api/branches', { name: name.value, governorate: gov.value, phone: phone.value || undefined }),
            { okMessage: 'تمت إضافة الفرع' });
        },
      },
        field('اسم الفرع', name), field('المحافظة', gov), field('الهاتف (اختياري)', phone),
        h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));
  }
}

// ---------- المستخدمون ----------
export async function viewUsers(main, { me }) {
  const isAdmin = me.role === 'admin';
  const [{ users }, { branches }] = await Promise.all([api('GET', '/api/users'), api('GET', '/api/branches')]);

  const canManage = (u) => isAdmin || (u.branch_id === me.branch_id && ['rep', 'storekeeper'].includes(u.role));

  const rows = users.map((u) =>
    h('tr', {},
      h('td', {}, u.full_name),
      h('td', {}, u.username),
      h('td', {}, ROLE_LABELS[u.role]),
      h('td', {}, u.branch_name || '—'),
      h('td', {}, statusBadge(u.is_active)),
      h('td', {}, canManage(u) && [
        u.id !== me.id && h('button', {
          class: 'link',
          onclick: () => run(() => api('PATCH', `/api/users/${u.id}`, { is_active: !u.is_active })),
        }, u.is_active ? 'تعطيل' : 'تفعيل'),
        u.id !== me.id && h('button', {
          class: 'link',
          onclick: () => {
            if (!confirm(`إعادة تعيين كلمة سر ${u.full_name}؟ ستُنهى جلساته وسيُطلب منه تغيير الكلمة عند أول دخول.`)) return;
            run(() => api('POST', `/api/users/${u.id}/reset-password`), {
              okMessage: (r) => ({
                message: `كلمة السر المؤقتة لـ ${r.username}: ${r.temp_password}  — أعطِها للموظف الآن (لن تظهر مرة ثانية). سيُطلب منه تغييرها عند أول دخول.`,
                kind: 'ok',
              }),
            });
          },
        }, 'إعادة تعيين كلمة السر'),
        u.id !== me.id && h('button', {
          class: 'link',
          onclick: () => {
            if (confirm(`إنهاء كل جلسات ${u.full_name} (يخرج من كل أجهزته)؟`)) {
              run(() => api('POST', `/api/users/${u.id}/revoke-sessions`), { okMessage: 'أُنهيت جلساته' });
            }
          },
        }, 'إنهاء الجلسات'),
      ]))
  );

  main.append(card('المستخدمون',
    table(['الاسم', 'اسم الدخول', 'الدور', 'الفرع', 'الحالة', 'إجراءات'], rows)));

  const roles = isAdmin ? Object.keys(ROLE_LABELS) : ['rep', 'storekeeper'];
  const fullName = h('input', { required: true });
  const username = h('input', { required: true, autocomplete: 'off', placeholder: 'ahmad.s' });
  const password = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '10' });
  const phone = h('input', {});
  const role = h('select', { required: true }, roles.map((r) => h('option', { value: r }, ROLE_LABELS[r])));
  const branch = isAdmin
    ? h('select', {}, h('option', { value: '' }, '— اختر الفرع —'), branches.filter((b) => b.is_active).map((b) => h('option', { value: b.id }, b.name)))
    : null;

  main.append(card('إضافة مستخدم',
    isAdmin && !branches.some((b) => b.is_active) ? emptyNotice('لا يوجد فرع فعّال. أنشئ فرعاً أولاً (المدير العام وحده لا يحتاج فرعاً).', 'branches', 'الذهاب إلى الفروع') : null,
    h('form', {
      class: 'grid',
      onsubmit: (e) => {
        e.preventDefault();
        const body = { full_name: fullName.value, username: username.value, password: password.value, role: role.value, phone: phone.value || undefined };
        if (branch && role.value !== 'admin') {
          if (!branch.value) return flash('اختر الفرع أولاً');
          body.branch_id = Number(branch.value);
        }
        run(() => api('POST', '/api/users', body), { okMessage: 'تمت إضافة المستخدم' });
      },
    },
      field('الاسم الكامل', fullName),
      field('اسم الدخول (إنجليزي)', username),
      field('كلمة سر مؤقتة (10 أحرف على الأقل)', password),
      field('الهاتف (اختياري)', phone),
      field('الدور', role),
      branch && field('الفرع', branch),
      h('button', { class: 'primary', type: 'submit' }, 'إضافة'))));
}

// ---------- حسابي ----------
export function viewAccount(main) {
  const current = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const next = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '10' });

  main.append(card('تغيير كلمة السر',
    h('form', {
      class: 'grid',
      onsubmit: (e) => {
        e.preventDefault();
        run(async () => {
          await api('POST', '/api/me/password', { current_password: current.value, new_password: next.value });
          current.value = '';
          next.value = '';
        }, { okMessage: 'تم تغيير كلمة السر' });
      },
    },
      field('كلمة السر الحالية', current),
      field('كلمة السر الجديدة (10 أحرف على الأقل، بدون اسم المستخدم)', next),
      h('button', { class: 'primary', type: 'submit' }, 'تغيير'))));
}
