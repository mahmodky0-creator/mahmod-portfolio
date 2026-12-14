(() => {
  // lib.js
  var ROLE_LABELS = {
    admin: "مدير عام",
    branch_manager: "مدير فرع",
    accountant: "محاسب",
    storekeeper: "أمين مخزن",
    rep: "مندوب"
  };
  var MOVEMENT_LABELS = {
    purchase: "إدخال بضاعة",
    load_out: "تحميل (خروج)",
    load_in: "تحميل (دخول)",
    sale: "بيع",
    return: "مرتجع",
    damage: "تالف / فاقد",
    count_adjust: "تسوية جرد",
    transfer: "نقل"
  };
  var state = { me: null, refresh: async () => {
  }, relogin: () => {
  }, onSuccess: null, goTab: () => {
  } };
  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") node.className = value;
      else if (key === "value") node.value = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, "");
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    for (const child of children.flat(Infinity)) {
      if (child != null && child !== false) node.append(child);
    }
    return node;
  }
  async function api(method, url, body) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : void 0,
        credentials: "same-origin"
      });
    } catch {
      const err = new Error("لا يوجد اتصال بالإنترنت. لم تتم العملية، حاول من جديد عند توفر الشبكة.");
      err.network = true;
      throw err;
    }
    let data = {};
    try {
      data = await res.json();
    } catch {
    }
    if (!res.ok) {
      const err = new Error(data.error || "حدث خطأ غير متوقع");
      err.status = res.status;
      err.details = data.errors;
      throw err;
    }
    return data;
  }
  var cachedGet = (url) => api("GET", url);
  var emptyNotice = (text, tabKey, buttonLabel) => h("div", { class: "flash warn" }, text, " ", h("button", { type: "button", class: "link", onclick: () => state.goTab(tabKey) }, buttonLabel));
  var field = (label, input) => h("label", {}, label, input);
  var flashBox = () => h("div", { id: "flash" });
  function flash(message, kind = "err", details) {
    const box = document.getElementById("flash");
    if (!box) return;
    const lines = Array.isArray(details) && details.length ? h("ul", {}, details.map((d) => h("li", {}, typeof d === "string" ? d : `الصف ${d.row}: ${d.message}`))) : null;
    box.replaceChildren(h("div", { class: `flash ${kind}` }, message, lines));
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  async function run(action, { okMessage, refresh = true } = {}) {
    try {
      const result = await action();
      state.onSuccess?.();
      if (refresh) await state.refresh();
      if (okMessage) {
        const m = typeof okMessage === "function" ? okMessage(result) : okMessage;
        if (m && typeof m === "object") flash(m.message, m.kind || "ok");
        else if (m) flash(m, "ok");
      }
      return result;
    } catch (err) {
      if (err.status === 401) return state.relogin();
      flash(err.message, "err", err.details);
    }
  }
  var statusBadge = (active) => h("span", { class: active ? "badge ok" : "badge off" }, active ? "فعّال" : "معطّل");
  var card = (title, ...children) => h("section", { class: "card" }, title && h("h2", {}, title), children);
  function table(headers, rows, { empty = "لا توجد بيانات" } = {}) {
    if (!rows.length) return h("p", { class: "muted" }, empty);
    return h(
      "table",
      {},
      h("thead", {}, h("tr", {}, headers.map((t) => h("th", {}, t)))),
      h("tbody", {}, rows)
    );
  }
  var ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function normDigits(str) {
    return String(str ?? "").replace(/[٠-٩]/g, (d) => ARABIC_DIGITS.indexOf(d)).replace(/٫/g, ".").replace(/[٬،,]/g, "").replace(/\$|usd|syp|دولار|ليرة|ل\.?\s?س\.?/gi, "").replace(/[\s\u00a0\u200e\u200f]/g, "");
  }
  var num = (str) => {
    const s2 = normDigits(str);
    return s2 === "" ? NaN : Number(s2);
  };
  var toMinor = (str) => {
    const n = num(str);
    return Number.isFinite(n) ? Math.round(n * 100) : NaN;
  };
  var CUR = { USD: "$", SYP: "ل.س" };
  var currencyName = (c) => CUR[c] || c;
  function money(minor, currency) {
    const v = Number(minor) / 100;
    const text = v.toLocaleString("en-US", {
      minimumFractionDigits: currency === "USD" ? 2 : 0,
      maximumFractionDigits: 2
    });
    return `${text} ${currencyName(currency)}`;
  }
  var fmtQty = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 3 });
  function qtyText(qtyBase, baseUnit, units = []) {
    const base = `${fmtQty(qtyBase)} ${baseUnit}`;
    const big = units.filter((u) => u.factor_to_base > 1 && qtyBase >= u.factor_to_base).sort((a, b) => b.factor_to_base - a.factor_to_base)[0];
    if (!big) return base;
    const whole = Math.floor(qtyBase / big.factor_to_base);
    const rest = Math.round((qtyBase - whole * big.factor_to_base) * 1e3) / 1e3;
    return `${base} (${fmtQty(whole)} ${big.name}${rest ? ` + ${fmtQty(rest)} ${baseUnit}` : ""})`;
  }
  var unitLabel = (u, baseUnit) => u.factor_to_base === 1 ? u.name : `${u.name} (${fmtQty(u.factor_to_base)} ${baseUnit})`;
  function itemsEditor(products, { allowZero = false, label = "الكمية" } = {}) {
    const active = products.filter((p) => p.is_active);
    const rowsBox = h("div", { class: "items" });
    const rows = [];
    const addRow = () => {
      const product = h(
        "select",
        {},
        h("option", { value: "" }, "— اختر المادة —"),
        active.map((p) => h("option", { value: p.id }, p.name))
      );
      const unit = h("select", {});
      const qty = h("input", { type: "text", inputmode: "decimal", placeholder: label, size: 8 });
      const row = h(
        "div",
        { class: "item-row" },
        product,
        unit,
        qty,
        h("button", { type: "button", class: "link", onclick: () => {
          rows.splice(rows.indexOf(entry), 1);
          row.remove();
        } }, "حذف")
      );
      const entry = { product, unit, qty };
      product.addEventListener("change", () => {
        const p = active.find((x) => x.id === Number(product.value));
        unit.replaceChildren(...p ? p.units.map((u) => h("option", { value: u.id }, unitLabel(u, p.base_unit))) : []);
      });
      rows.push(entry);
      rowsBox.append(row);
    };
    addRow();
    const node = h(
      "div",
      { class: "items-editor" },
      rowsBox,
      h("button", { type: "button", class: "secondary", onclick: addRow }, "+ إضافة مادة")
    );
    node._draft = {
      get: () => rows.map((r) => ({ product: r.product.value, unit: r.unit.value, qty: r.qty.value })),
      set: (snap) => {
        rowsBox.replaceChildren();
        rows.length = 0;
        const list = snap.length ? snap : [{}];
        for (const s2 of list) {
          addRow();
          const r = rows[rows.length - 1];
          if (s2.product && [...r.product.options].some((o) => o.value === s2.product)) {
            r.product.value = s2.product;
            r.product.dispatchEvent(new Event("change"));
            if ([...r.unit.options].some((o) => o.value === s2.unit)) r.unit.value = s2.unit;
          }
          r.qty.value = s2.qty ?? "";
        }
      }
    };
    const getItems = () => {
      const items = rows.filter((r) => r.product.value || r.qty.value.trim()).map((r, i) => {
        const q = num(r.qty.value);
        if (!r.product.value) throw new Error(`السطر ${i + 1}: اختر المادة`);
        if (!Number.isFinite(q) || q < 0 || !allowZero && q === 0) throw new Error(`السطر ${i + 1}: ${label} غير صالحة`);
        return { product_id: Number(r.product.value), unit_id: Number(r.unit.value), qty: q };
      });
      if (!items.length) throw new Error("أضف مادة واحدة على الأقل");
      return items;
    };
    return { node, getItems };
  }
  var can = {
    editCatalog: (role) => ["admin", "accountant"].includes(role),
    stockStaff: (role) => ["admin", "branch_manager", "storekeeper"].includes(role),
    manageCustomers: (role) => ["admin", "branch_manager"].includes(role),
    addCustomer: (role) => ["admin", "branch_manager", "rep"].includes(role)
  };
  function fmtTime(sqlTime) {
    if (!sqlTime) return "—";
    const d = /* @__PURE__ */ new Date(sqlTime.replace(" ", "T") + "Z");
    return Number.isNaN(d.getTime()) ? sqlTime : d.toLocaleString("en-GB", { hour12: false, dateStyle: "short", timeStyle: "short" });
  }

  // views/admin.js
  var GOVERNORATES = [
    "دمشق",
    "ريف دمشق",
    "حلب",
    "حمص",
    "حماة",
    "اللاذقية",
    "طرطوس",
    "إدلب",
    "دير الزور",
    "الرقة",
    "الحسكة",
    "درعا",
    "السويداء",
    "القنيطرة"
  ];
  async function viewBranches(main, { me }) {
    const { branches } = await api("GET", "/api/branches");
    const isAdmin = me.role === "admin";
    const rows = branches.map(
      (b) => h(
        "tr",
        {},
        h("td", {}, String(b.id)),
        h("td", {}, b.name),
        h("td", {}, b.governorate),
        h("td", {}, b.phone || "—"),
        h("td", {}, statusBadge(b.is_active)),
        isAdmin && h(
          "td",
          {},
          h("button", {
            class: "link",
            onclick: () => run(() => api("PATCH", `/api/branches/${b.id}`, { is_active: !b.is_active }))
          }, b.is_active ? "تعطيل" : "تفعيل")
        )
      )
    );
    main.append(card(
      isAdmin ? "الفروع" : "فرعي",
      table(["#", "الفرع", "المحافظة", "الهاتف", "الحالة", isAdmin && "إجراءات"].filter(Boolean), rows)
    ));
    if (isAdmin) {
      const name = h("input", { required: true });
      const gov = h("select", { required: true }, GOVERNORATES.map((g) => h("option", { value: g }, g)));
      const phone = h("input", {});
      main.append(card(
        "إضافة فرع",
        h(
          "form",
          {
            class: "grid",
            onsubmit: (e) => {
              e.preventDefault();
              run(
                () => api("POST", "/api/branches", { name: name.value, governorate: gov.value, phone: phone.value || void 0 }),
                { okMessage: "تمت إضافة الفرع" }
              );
            }
          },
          field("اسم الفرع", name),
          field("المحافظة", gov),
          field("الهاتف (اختياري)", phone),
          h("button", { class: "primary", type: "submit" }, "إضافة")
        )
      ));
    }
  }
  async function viewUsers(main, { me }) {
    const isAdmin = me.role === "admin";
    const [{ users }, { branches }] = await Promise.all([api("GET", "/api/users"), api("GET", "/api/branches")]);
    const canManage = (u) => isAdmin || u.branch_id === me.branch_id && ["rep", "storekeeper"].includes(u.role);
    const rows = users.map(
      (u) => h(
        "tr",
        {},
        h("td", {}, u.full_name),
        h("td", {}, u.username),
        h("td", {}, ROLE_LABELS[u.role]),
        h("td", {}, u.branch_name || "—"),
        h("td", {}, statusBadge(u.is_active)),
        h("td", {}, canManage(u) && [
          u.id !== me.id && h("button", {
            class: "link",
            onclick: () => run(() => api("PATCH", `/api/users/${u.id}`, { is_active: !u.is_active }))
          }, u.is_active ? "تعطيل" : "تفعيل"),
          u.id !== me.id && h("button", {
            class: "link",
            onclick: () => {
              if (!confirm(`إعادة تعيين كلمة سر ${u.full_name}؟ ستُنهى جلساته وسيُطلب منه تغيير الكلمة عند أول دخول.`)) return;
              run(() => api("POST", `/api/users/${u.id}/reset-password`), {
                okMessage: (r) => ({
                  message: `كلمة السر المؤقتة لـ ${r.username}: ${r.temp_password}  — أعطِها للموظف الآن (لن تظهر مرة ثانية). سيُطلب منه تغييرها عند أول دخول.`,
                  kind: "ok"
                })
              });
            }
          }, "إعادة تعيين كلمة السر"),
          u.id !== me.id && h("button", {
            class: "link",
            onclick: () => {
              if (confirm(`إنهاء كل جلسات ${u.full_name} (يخرج من كل أجهزته)؟`)) {
                run(() => api("POST", `/api/users/${u.id}/revoke-sessions`), { okMessage: "أُنهيت جلساته" });
              }
            }
          }, "إنهاء الجلسات")
        ])
      )
    );
    main.append(card(
      "المستخدمون",
      table(["الاسم", "اسم الدخول", "الدور", "الفرع", "الحالة", "إجراءات"], rows)
    ));
    const roles = isAdmin ? Object.keys(ROLE_LABELS) : ["rep", "storekeeper"];
    const fullName = h("input", { required: true });
    const username = h("input", { required: true, autocomplete: "off", placeholder: "ahmad.s" });
    const password = h("input", { type: "password", required: true, autocomplete: "new-password", minlength: "10" });
    const phone = h("input", {});
    const role = h("select", { required: true }, roles.map((r) => h("option", { value: r }, ROLE_LABELS[r])));
    const branch = isAdmin ? h("select", {}, h("option", { value: "" }, "— اختر الفرع —"), branches.filter((b) => b.is_active).map((b) => h("option", { value: b.id }, b.name))) : null;
    main.append(card(
      "إضافة مستخدم",
      isAdmin && !branches.some((b) => b.is_active) ? emptyNotice("لا يوجد فرع فعّال. أنشئ فرعاً أولاً (المدير العام وحده لا يحتاج فرعاً).", "branches", "الذهاب إلى الفروع") : null,
      h(
        "form",
        {
          class: "grid",
          onsubmit: (e) => {
            e.preventDefault();
            const body = { full_name: fullName.value, username: username.value, password: password.value, role: role.value, phone: phone.value || void 0 };
            if (branch && role.value !== "admin") {
              if (!branch.value) return flash("اختر الفرع أولاً");
              body.branch_id = Number(branch.value);
            }
            run(() => api("POST", "/api/users", body), { okMessage: "تمت إضافة المستخدم" });
          }
        },
        field("الاسم الكامل", fullName),
        field("اسم الدخول (إنجليزي)", username),
        field("كلمة سر مؤقتة (10 أحرف على الأقل)", password),
        field("الهاتف (اختياري)", phone),
        field("الدور", role),
        branch && field("الفرع", branch),
        h("button", { class: "primary", type: "submit" }, "إضافة")
      )
    ));
  }
  function viewAccount(main) {
    const current = h("input", { type: "password", required: true, autocomplete: "current-password" });
    const next = h("input", { type: "password", required: true, autocomplete: "new-password", minlength: "10" });
    main.append(card(
      "تغيير كلمة السر",
      h(
        "form",
        {
          class: "grid",
          onsubmit: (e) => {
            e.preventDefault();
            run(async () => {
              await api("POST", "/api/me/password", { current_password: current.value, new_password: next.value });
              current.value = "";
              next.value = "";
            }, { okMessage: "تم تغيير كلمة السر" });
          }
        },
        field("كلمة السر الحالية", current),
        field("كلمة السر الجديدة (10 أحرف على الأقل، بدون اسم المستخدم)", next),
        h("button", { class: "primary", type: "submit" }, "تغيير")
      )
    ));
  }

  // csv.js
  function decodeBytes(buffer) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
    } catch {
      return new TextDecoder("windows-1256").decode(buffer);
    }
  }
  function parseCsv(text) {
    const firstLine = text.split(/\r?\n/, 1)[0] || "";
    const delimiter = [",", ";", "	"].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else quoted = false;
        } else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delimiter) {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell);
        cell = "";
        rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell !== "" || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
  }
  function toObjects(rows, columns) {
    if (rows.length < 2) throw new Error("الملف فارغ أو فيه صف العناوين فقط");
    const header = rows[0].map((c) => c.toLowerCase().replace(/\s+/g, " ").trim());
    const index = {};
    for (const [key, def] of Object.entries(columns)) {
      const i = header.findIndex((h2) => def.aliases.some((a) => a.toLowerCase() === h2));
      if (i === -1 && def.required) {
        throw new Error(`لم أجد عمود «${def.aliases[0]}» في الملف. الأعمدة الموجودة: ${rows[0].join("، ")}`);
      }
      index[key] = i;
    }
    return rows.slice(1).map((r) => {
      const o = {};
      for (const key of Object.keys(columns)) o[key] = index[key] >= 0 ? r[index[key]] ?? "" : "";
      return o;
    });
  }
  var numberOrNull = (s2) => {
    const t = normDigits(s2);
    if (t === "") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  };
  function downloadCsv(filename, rows) {
    const safe = (c) => /^[=+\-@\t\r]/.test(c) && !/^-?\d+(\.\d+)?$/.test(c) ? `'${c}` : c;
    const esc = (c0) => {
      const c = safe(c0);
      return /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c;
    };
    const body = rows.map((r) => r.map((c) => esc(String(c ?? ""))).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e3);
  }
  async function readCsvFile(file) {
    if (file.size > 4e6) throw new Error("الملف كبير جداً (الحد 4 ميغابايت)");
    return parseCsv(decodeBytes(await file.arrayBuffer()));
  }

  // views/catalog.js
  var PRODUCT_COLUMNS = {
    name: { aliases: ["الاسم", "اسم المادة", "المادة", "اسم المنتج", "name"], required: true },
    base_unit: { aliases: ["الوحدة الأساسية", "الوحدة", "base_unit", "unit"], required: true },
    category: { aliases: ["التصنيف", "الفئة", "category"] },
    external_code: { aliases: ["رمز الأمين", "رمز المادة", "الرمز", "code", "external_code"] },
    sku: { aliases: ["الباركود", "sku"] },
    unit2_name: { aliases: ["الوحدة الثانية", "unit2"] },
    unit2_factor: { aliases: ["معامل الوحدة الثانية", "عدد الأساسية بالثانية", "factor2"] }
  };
  function productsFromFile(rows) {
    return toObjects(rows, PRODUCT_COLUMNS).map((o) => {
      const factor = numberOrNull(o.unit2_factor);
      const row = { name: o.name, base_unit: o.base_unit, category: o.category, external_code: o.external_code, sku: o.sku };
      if (o.unit2_name) row.extra_units = [{ name: o.unit2_name, factor_to_base: factor === null ? 0 : factor }];
      return row;
    });
  }
  function importCard({ title, hint, templateName, templateRows, parse, send, extra }) {
    let rows = null;
    const info = h("p", { class: "muted" }, "لم يُختر ملف بعد");
    const btn = h("button", { class: "primary", type: "button", disabled: true }, "رفع الملف");
    const file = h("input", { type: "file", accept: ".csv,.txt,text/csv" });
    file.addEventListener("change", async () => {
      rows = null;
      btn.disabled = true;
      if (!file.files[0]) return;
      try {
        rows = parse(await readCsvFile(file.files[0]));
        info.textContent = `تمت قراءة ${rows.length} صف. راجع الأمثلة ثم اضغط «رفع الملف»: ${rows.slice(0, 2).map((r) => r.name || r.shop_name).join("، ")}…`;
        btn.disabled = false;
      } catch (err) {
        rows = null;
        info.textContent = "";
        flash(err.message);
      }
    });
    btn.addEventListener("click", () => {
      if (!rows) return;
      run(() => send(rows), {
        okMessage: (r) => `تم الاستيراد: ${r.created} جديد، ${r.updated} محدَّث`
      });
    });
    return card(
      title,
      h("p", { class: "muted" }, hint),
      h(
        "div",
        { class: "row" },
        h("button", { class: "secondary", type: "button", onclick: () => downloadCsv(templateName, templateRows) }, "تنزيل ملف نموذجي"),
        extra,
        file,
        btn
      ),
      info
    );
  }
  async function editProductCard(p, categories) {
    const { price_lists: lists } = await api("GET", "/api/price-lists");
    const priceRows = await Promise.all(lists.map(async (l) => ({ list: l, prices: (await api("GET", `/api/price-lists/${l.id}/prices`)).prices.filter((x) => x.product_id === p.id) })));
    const name = h("input", { value: p.name, required: true, maxlength: 150 });
    const code = h("input", { value: p.external_code || "" });
    const sku = h("input", { value: p.sku || "" });
    const cat = h("select", {}, h("option", { value: "" }, "— بدون —"), categories.map((c) => h("option", { value: c.id, selected: c.id === p.category_id }, c.name)));
    const cells = [];
    const body = [];
    for (const { list, prices } of priceRows) {
      for (const u of p.units) {
        const row = [h("td", {}, list.is_active ? list.name : `${list.name} (معطّلة)`), h("td", {}, unitLabel(u, p.base_unit))];
        for (const cur of ["USD", "SYP"]) {
          const old = prices.find((x) => x.unit_id === u.id && x.currency === cur);
          const input = h("input", { type: "text", inputmode: "decimal", value: old ? String(old.price / 100) : "", placeholder: "—", class: "price-input" });
          cells.push({ list, unit: u, cur, old: old ? old.price : null, input });
          row.push(h("td", {}, input));
        }
        body.push(h("tr", {}, row));
      }
    }
    const savePrices = () => {
      const changes = [];
      for (const c of cells) {
        const raw = c.input.value.trim();
        if (raw === "") continue;
        const minor = toMinor(raw);
        if (!Number.isFinite(minor) || minor < 0) throw new Error(`سعر غير صالح بنشرة «${c.list.name}»`);
        if (minor !== c.old) changes.push({ ...c, minor });
      }
      if (!changes.length) throw new Error("لم تغيّر أي سعر");
      const summary = changes.map((c) => `${c.list.name} / ${unitLabel(c.unit, p.base_unit)}: ${c.old === null ? "جديد" : money(c.old, c.cur)} ← ${money(c.minor, c.cur)}`).join("\n");
      if (!confirm(`تأكيد تغيير الأسعار؟ (الفواتير السابقة لا تتأثر)

${summary}`)) return null;
      changes.sort((a, b) => (a.cur === "USD" ? -1 : 1) - (b.cur === "USD" ? -1 : 1));
      return changes;
    };
    return card(
      `تعديل: ${p.name}`,
      h(
        "form",
        {
          class: "grid",
          onsubmit: (e) => {
            e.preventDefault();
            run(() => api("PATCH", `/api/products/${p.id}`, {
              name: name.value,
              external_code: code.value || null,
              sku: sku.value || null,
              category_id: cat.value ? Number(cat.value) : null
            }), { okMessage: "تم حفظ بيانات المنتج" });
          }
        },
        field("اسم المنتج", name),
        field("رمز الأمين", code),
        field("الباركود", sku),
        field("التصنيف", cat),
        h("button", { class: "primary", type: "submit" }, "حفظ البيانات")
      ),
      h("h4", {}, "الأسعار"),
      h("p", { class: "muted" }, "غيّر السعر داخل الخانة ثم «حفظ الأسعار». السعر القديم يبقى بالتاريخ والفواتير السابقة لا تتأثر. إن غيّرت الدولار حدّث الليرة أيضاً. الخانة الفارغة تعني لا سعر لهذه النشرة (أضفه من تبويب نشرات الأسعار). الوحدة الأساسية ومعاملات الوحدات لا تُعدَّل هنا لأنها مرتبطة بالمخزون."),
      body.length ? table(["النشرة", "الوحدة", "سعر الدولار ($)", "سعر الليرة (ل.س)"], body) : h("p", { class: "muted" }, "لا توجد نشرات أسعار بعد."),
      h(
        "div",
        { class: "row" },
        body.length && h("button", {
          class: "primary",
          type: "button",
          onclick: () => run(async () => {
            const changes = savePrices();
            if (!changes) return;
            for (const c of changes) {
              await api("PUT", `/api/price-lists/${c.list.id}/prices`, { product_id: p.id, unit_id: c.unit.id, currency: c.cur, price: c.minor });
            }
          }, { okMessage: "تم حفظ الأسعار" })
        }, "حفظ الأسعار"),
        h("button", { class: "secondary", type: "button", onclick: () => {
          editingProduct = null;
          state.refresh();
        } }, "إغلاق")
      )
    );
  }
  var productSearch = "";
  var editingProduct = null;
  async function viewProducts(main, { me }) {
    const [{ products }, { categories }] = await Promise.all([api("GET", "/api/products"), api("GET", "/api/categories")]);
    const writer = can.editCatalog(me.role);
    const tbody = h("tbody");
    const draw = () => {
      const q = productSearch.trim().toLowerCase();
      const shown = products.filter((p) => !q || [p.name, p.external_code, p.sku].some((v) => (v || "").toLowerCase().includes(q)));
      tbody.replaceChildren(...shown.map((p) => h(
        "tr",
        {},
        h("td", {}, p.name),
        h("td", {}, p.external_code || "—"),
        h("td", {}, p.category_name || "—"),
        h("td", {}, p.units.map((u) => unitLabel(u, p.base_unit)).join("، ")),
        h("td", {}, statusBadge(p.is_active)),
        writer && h(
          "td",
          {},
          h("button", { class: "link", onclick: () => {
            editingProduct = p.id;
            state.refresh();
          } }, "تعديل"),
          " ",
          h("button", {
            class: "link",
            title: p.is_active ? "يخفيه من الفواتير الجديدة ولا يحذف شيئاً" : "يرجعه للفواتير",
            onclick: () => run(() => api("PATCH", `/api/products/${p.id}`, { is_active: !p.is_active }))
          }, p.is_active ? "تعطيل" : "تفعيل")
        )
      )));
      count.textContent = `${shown.length} من ${products.length}`;
    };
    const search2 = h("input", { type: "search", placeholder: "بحث بالاسم أو الرمز…", value: productSearch });
    search2.addEventListener("input", () => {
      productSearch = search2.value;
      draw();
    });
    const count = h("span", { class: "muted" });
    main.append(card(
      "المنتجات",
      h("div", { class: "row" }, search2, count),
      products.length ? h(
        "table",
        {},
        h("thead", {}, h("tr", {}, ["المنتج", "رمز الأمين", "التصنيف", "الوحدات", "الحالة", writer && "إجراءات"].filter(Boolean).map((t) => h("th", {}, t)))),
        tbody
      ) : h("p", { class: "muted" }, "لا توجد منتجات بعد.")
    ));
    draw();
    if (!writer) return;
    const editing = products.find((x) => x.id === editingProduct);
    if (editing) main.append(await editProductCard(editing, categories));
    const name = h("input", { required: true });
    const baseUnit = h("input", { required: true, placeholder: "قطعة / كغ / علبة", list: "unit-suggestions" });
    const units = h("datalist", { id: "unit-suggestions" }, ["قطعة", "كغ", "علبة", "كيس", "ليتر"].map((u) => h("option", { value: u })));
    const category = h("select", {}, h("option", { value: "" }, "— بدون —"), categories.map((c) => h("option", { value: c.id }, c.name)));
    const newCategory = h("input", { placeholder: "أو اكتب تصنيفاً جديداً" });
    const code = h("input", { placeholder: "اختياري" });
    const u2name = h("input", { placeholder: "مثلاً: كرتونة" });
    const u2factor = h("input", { type: "text", inputmode: "decimal", placeholder: "مثلاً: 24" });
    main.append(card(
      "إضافة منتج",
      units,
      h(
        "form",
        {
          class: "grid",
          onsubmit: (e) => {
            e.preventDefault();
            run(async () => {
              let categoryId = category.value ? Number(category.value) : void 0;
              if (newCategory.value.trim()) categoryId = (await api("POST", "/api/categories", { name: newCategory.value })).id;
              const body = { name: name.value, base_unit: baseUnit.value, category_id: categoryId, external_code: code.value || void 0 };
              if (u2name.value.trim()) {
                const f = num(u2factor.value);
                if (!(f > 0)) throw new Error("اكتب كم وحدة أساسية بالوحدة الثانية (رقم أكبر من صفر)");
                body.units = [{ name: u2name.value, factor_to_base: f }];
              }
              return api("POST", "/api/products", body);
            }, { okMessage: "تمت إضافة المنتج" });
          }
        },
        field("اسم المنتج", name),
        field("الوحدة الأساسية (الأصغر)", baseUnit),
        field("التصنيف", category),
        field("تصنيف جديد", newCategory),
        field("رمز الأمين", code),
        field("وحدة ثانية (اختياري)", u2name),
        field("تحتوي كم وحدة أساسية؟", u2factor),
        h("button", { class: "primary", type: "submit" }, "إضافة")
      )
    ));
    main.append(importCard({
      title: "استيراد منتجات من ملف",
      hint: "احفظ ملف Excel بصيغة CSV (حفظ باسم ← CSV). الأعمدة المطلوبة: الاسم، الوحدة الأساسية. إعادة رفع نفس الملف تحدّث المنتجات ولا تكرّرها.",
      templateName: "نموذج-المنتجات.csv",
      templateRows: [
        ["الاسم", "الوحدة الأساسية", "التصنيف", "رمز الأمين", "الباركود", "الوحدة الثانية", "معامل الوحدة الثانية"],
        ["مرتديلا سابينا 180غ", "قطعة", "لحوم", "044", "", "كرتونة", "24"],
        ["زعتر معجنات 5 كغ", "كيس", "توابل", "02701", "", "", ""]
      ],
      parse: productsFromFile,
      send: (rows) => api("POST", "/api/products/import", { rows })
    }));
  }
  var selectedList = null;
  async function viewPrices(main, { me }) {
    const [{ price_lists: lists }, { products }] = await Promise.all([api("GET", "/api/price-lists"), api("GET", "/api/products?active=1")]);
    const writer = can.editCatalog(me.role);
    if (!lists.some((l) => l.id === selectedList)) selectedList = lists[0]?.id ?? null;
    const picker = h(
      "select",
      { onchange: (e) => {
        selectedList = Number(e.target.value);
        state.refresh();
      } },
      lists.map((l) => h("option", { value: l.id, selected: l.id === selectedList }, l.is_active ? l.name : `${l.name} (معطّلة)`))
    );
    const newName = h("input", { placeholder: "اسم نشرة جديدة، مثلاً: نشرة الجملة" });
    main.append(card(
      "نشرات الأسعار",
      h("p", { class: "muted" }, "النشرة = قائمة أسعار المواد لمجموعة عملاء (جملة، مفرق، طرطوس…). كل عميل يُربط بنشرة، وأسعار فاتورته تُؤخذ منها. أما سعر صرف الدولار اليومي فيُحدَّد من تبويب «الصرف والخصومات» وهو منفصل عن النشرات."),
      h(
        "div",
        { class: "row" },
        lists.length ? field("النشرة", picker) : h("p", { class: "muted" }, "لا توجد نشرات بعد."),
        writer && h("form", {
          class: "row",
          onsubmit: (e) => {
            e.preventDefault();
            run(async () => {
              selectedList = (await api("POST", "/api/price-lists", { name: newName.value })).id;
            }, { okMessage: "تمت إضافة النشرة" });
          }
        }, newName, h("button", { class: "primary", type: "submit" }, "إنشاء"))
      )
    ));
    if (selectedList == null) return;
    const current = lists.find((l) => l.id === selectedList);
    if (writer && current) {
      const rename = h("input", { value: current.name, maxlength: 80, required: true });
      main.append(card(
        `إعدادات النشرة: ${current.name}`,
        h(
          "form",
          {
            class: "row",
            onsubmit: (e) => {
              e.preventDefault();
              run(() => api("PATCH", `/api/price-lists/${current.id}`, { name: rename.value }), { okMessage: "تم تغيير اسم النشرة" });
            }
          },
          field("الاسم", rename),
          h("button", { class: "primary", type: "submit" }, "حفظ الاسم"),
          h("button", {
            type: "button",
            class: "secondary",
            onclick: () => run(() => api("PATCH", `/api/price-lists/${current.id}`, { is_active: !current.is_active }), { okMessage: current.is_active ? "تم تعطيل النشرة" : "تم تفعيل النشرة" })
          }, current.is_active ? "تعطيل النشرة" : "تفعيل النشرة")
        )
      ));
    }
    const { prices } = await api("GET", `/api/price-lists/${selectedList}/prices`);
    main.append(card(
      "الأسعار الحالية",
      table(
        ["المنتج", "الوحدة", "السعر", "منذ"],
        prices.map((p) => h("tr", {}, h("td", {}, p.product_name), h("td", {}, p.unit_name), h("td", {}, money(p.price, p.currency)), h("td", {}, p.valid_from))),
        { empty: "لا توجد أسعار بهذه النشرة بعد." }
      )
    ));
    if (!writer) return;
    const product = h("select", { required: true }, h("option", { value: "" }, "— اختر المنتج —"), products.map((p) => h("option", { value: p.id }, p.name)));
    const unit = h("select", { required: true });
    const currency = h("select", {}, h("option", { value: "USD" }, "دولار ($)"), h("option", { value: "SYP" }, "ليرة سورية (ل.س)"));
    const price = h("input", { type: "text", inputmode: "decimal", required: true, placeholder: "مثلاً: 12.50" });
    product.addEventListener("change", () => {
      const p = products.find((x) => x.id === Number(product.value));
      unit.replaceChildren(...p ? p.units.map((u) => h("option", { value: u.id }, unitLabel(u, p.base_unit))) : []);
    });
    main.append(card(
      "تحديد سعر",
      h("p", { class: "muted" }, "عند تغيير سعر موجود يبقى القديم بالتاريخ، والفواتير السابقة لا تتأثر."),
      h(
        "form",
        {
          class: "grid",
          onsubmit: (e) => {
            e.preventDefault();
            const minor = toMinor(price.value);
            if (!Number.isFinite(minor) || minor < 0) return flash("السعر غير صالح");
            run(() => api("PUT", `/api/price-lists/${selectedList}/prices`, {
              product_id: Number(product.value),
              unit_id: Number(unit.value),
              currency: currency.value,
              price: minor
            }), { okMessage: `تم حفظ السعر (${fmtQty(minor / 100)})` });
          }
        },
        field("المنتج", product),
        field("الوحدة", unit),
        field("العملة", currency),
        field("السعر", price),
        h("button", { class: "primary", type: "submit" }, "حفظ")
      )
    ));
  }

  // views/customers.js
  var CUSTOMER_COLUMNS = {
    shop_name: { aliases: ["اسم المحل", "المحل", "اسم العميل", "العميل", "الاسم", "shop_name"], required: true },
    owner_name: { aliases: ["المالك", "اسم المالك", "owner_name"] },
    phone: { aliases: ["الهاتف", "الموبايل", "phone"] },
    address: { aliases: ["العنوان", "address"] },
    external_code: { aliases: ["رمز الأمين", "رمز العميل", "الرمز", "external_code"] },
    rep_username: { aliases: ["المندوب", "اسم دخول المندوب", "rep"] },
    price_list: { aliases: ["النشرة", "price_list"] },
    credit: { aliases: ["سقف الدين", "سقف الدين بالدولار", "credit"] }
  };
  function customersFromFile(rows) {
    return toObjects(rows, CUSTOMER_COLUMNS).map((o) => {
      const credit = numberOrNull(o.credit);
      return {
        shop_name: o.shop_name,
        owner_name: o.owner_name,
        phone: o.phone,
        address: o.address,
        external_code: o.external_code,
        rep_username: o.rep_username,
        price_list: o.price_list,
        credit_limit_usd: credit === null ? void 0 : Math.round(credit * 100)
        // الدولار → الجزء من مئة (فارغ = لا يتغير)
      };
    });
  }
  var search = "";
  var editingId = null;
  var importBranch = null;
  async function viewCustomers(main, { me }) {
    const isRep = me.role === "rep";
    const manager = can.manageCustomers(me.role);
    const isAdmin = me.role === "admin";
    const [{ customers }, { price_lists: lists }, { branches }, { warehouses }] = await Promise.all([
      api("GET", "/api/customers"),
      api("GET", "/api/price-lists"),
      api("GET", "/api/branches"),
      // المندوبون يُستخرجون من مستودعات السيارات (متاحة لكل الأدوار المناسبة)
      manager ? api("GET", "/api/warehouses") : Promise.resolve({ warehouses: [] })
    ]);
    const reps = warehouses.filter((w) => w.type === "van" && w.rep_id && w.is_active);
    const tbody = h("tbody");
    const count = h("span", { class: "muted" });
    const draw = () => {
      const q = search.trim().toLowerCase();
      const shown = customers.filter((c) => !q || [c.shop_name, c.owner_name, c.phone, c.external_code].some((v) => (v || "").toLowerCase().includes(q)));
      tbody.replaceChildren(...shown.map((c) => h(
        "tr",
        {},
        h("td", {}, c.shop_name),
        h("td", {}, c.owner_name || "—"),
        h("td", {}, c.phone || "—"),
        isAdmin && h("td", {}, c.branch_name),
        !isRep && h("td", {}, c.rep_name || "—"),
        !isRep && h("td", {}, c.price_list_name || (c.is_active ? h("span", { class: "neg", title: "لا يمكن إصدار فاتورة له قبل ربطه بنشرة" }, "بدون نشرة ⚠") : "—")),
        manager && h("td", {}, money(c.credit_limit_usd, "USD")),
        h("td", {}, statusBadge(c.is_active)),
        h("td", {}, h("button", { class: "link", onclick: () => {
          editingId = c.id;
          state.refresh();
        } }, "تعديل"))
      )));
      count.textContent = `${shown.length} من ${customers.length}`;
    };
    const searchBox = h("input", { type: "search", placeholder: "بحث بالاسم أو الهاتف أو الرمز…", value: search });
    searchBox.addEventListener("input", () => {
      search = searchBox.value;
      draw();
    });
    const headers = ["المحل", "المالك", "الهاتف", isAdmin && "الفرع", !isRep && "المندوب", !isRep && "النشرة", manager && "سقف الدين", "الحالة", ""].filter((x) => x !== false);
    main.append(card(
      isRep ? "عملائي" : "العملاء",
      h("div", { class: "row" }, searchBox, count),
      customers.length ? h("table", {}, h("thead", {}, h("tr", {}, headers.map((t) => h("th", {}, t)))), tbody) : h("p", { class: "muted" }, "لا يوجد عملاء بعد.")
    ));
    draw();
    const editing = customers.find((c) => c.id === editingId);
    if (editing) {
      const f = {
        shop_name: h("input", { value: editing.shop_name, required: true }),
        owner_name: h("input", { value: editing.owner_name || "" }),
        phone: h("input", { value: editing.phone || "" }),
        address: h("input", { value: editing.address || "" })
      };
      const repSel = h(
        "select",
        {},
        h("option", { value: "" }, "— بدون —"),
        reps.filter((r) => r.branch_id === editing.branch_id).map((r) => h("option", { value: r.rep_id, selected: r.rep_id === editing.rep_id }, r.rep_name))
      );
      const listSel = h(
        "select",
        {},
        h("option", { value: "" }, "— بدون —"),
        lists.filter((l) => l.is_active).map((l) => h("option", { value: l.id, selected: l.id === editing.price_list_id }, l.name))
      );
      const credit = h("input", { type: "text", inputmode: "decimal", value: String(editing.credit_limit_usd / 100) });
      const code = h("input", { value: editing.external_code || "" });
      const active = h("select", {}, h("option", { value: "1", selected: editing.is_active }, "فعّال"), h("option", { value: "0", selected: !editing.is_active }, "معطّل"));
      main.append(card(
        `تعديل: ${editing.shop_name}`,
        h(
          "form",
          {
            class: "grid",
            onsubmit: (e) => {
              e.preventDefault();
              const body = { shop_name: f.shop_name.value, owner_name: f.owner_name.value || null, phone: f.phone.value || null, address: f.address.value || null };
              if (manager) {
                const c = toMinor(credit.value);
                if (!Number.isFinite(c) || c < 0) return flash("سقف الدين غير صالح: اكتب رقماً فقط، مثل 500");
                Object.assign(body, {
                  rep_id: repSel.value ? Number(repSel.value) : null,
                  price_list_id: listSel.value ? Number(listSel.value) : null,
                  credit_limit_usd: c,
                  external_code: code.value || null,
                  is_active: active.value === "1"
                });
              }
              run(async () => {
                await api("PATCH", `/api/customers/${editing.id}`, body);
                editingId = null;
              }, { okMessage: "تم حفظ التعديل" });
            }
          },
          field("اسم المحل", f.shop_name),
          field("المالك", f.owner_name),
          field("الهاتف", f.phone),
          field("العنوان", f.address),
          manager && [field("المندوب", repSel), field("النشرة", listSel), field("سقف الدين ($)", credit), field("رمز الأمين", code), field("الحالة", active)],
          h("button", { class: "primary", type: "submit" }, "حفظ"),
          h("button", { class: "secondary", type: "button", onclick: () => {
            editingId = null;
            state.refresh();
          } }, "إلغاء")
        )
      ));
    }
    if (can.addCustomer(me.role)) {
      const shop = h("input", { required: true });
      const owner = h("input", {});
      const phone = h("input", {});
      const address = h("input", {});
      const activeBranches = branches.filter((b) => b.is_active);
      const branchSel = isAdmin ? h("select", { required: true }, h("option", { value: "" }, "— اختر الفرع —"), activeBranches.map((b) => h("option", { value: b.id }, b.name))) : null;
      const repSel = manager ? h("select", {}, h("option", { value: "" }, "— بدون —"), reps.map((r) => h("option", { value: r.rep_id, "data-branch": r.branch_id }, `${r.rep_name}${isAdmin ? ` (${r.branch_name})` : ""}`))) : null;
      const listSel = manager ? h("select", {}, h("option", { value: "" }, "— بدون —"), lists.filter((l) => l.is_active).map((l) => h("option", { value: l.id }, l.name))) : null;
      const credit = manager ? h("input", { type: "text", inputmode: "decimal", placeholder: "0 = بدون دين" }) : null;
      const code = manager ? h("input", {}) : null;
      main.append(card(
        "إضافة عميل",
        isAdmin && !activeBranches.length ? emptyNotice(branches.length ? "كل الفروع معطّلة، فعّل فرعاً أو أنشئ فرعاً جديداً قبل إضافة عميل." : "لا يوجد أي فرع بعد. أنشئ فرعاً أولاً (مثل «فرع طرطوس») ثم ارجع لإضافة العميل.", "branches", "الذهاب إلى الفروع") : null,
        isRep ? h("p", { class: "muted" }, "العميل الجديد يُسجَّل باسمك. النشرة وسقف الدين تحددها الإدارة.") : null,
        h(
          "form",
          {
            class: "grid",
            onsubmit: (e) => {
              e.preventDefault();
              const body = { shop_name: shop.value, owner_name: owner.value || void 0, phone: phone.value || void 0, address: address.value || void 0 };
              if (isAdmin) {
                if (!branchSel.value) return flash("اختر الفرع أولاً" + (activeBranches.length ? "" : " (لا يوجد فرع فعّال، أنشئ فرعاً من تبويب الفروع)"));
                body.branch_id = Number(branchSel.value);
              }
              if (manager) {
                const c = credit.value.trim() ? toMinor(credit.value) : 0;
                if (!Number.isFinite(c) || c < 0) return flash("سقف الدين غير صالح: اكتب رقماً فقط، مثل 500");
                Object.assign(body, { rep_id: repSel.value ? Number(repSel.value) : void 0, price_list_id: listSel.value ? Number(listSel.value) : void 0, credit_limit_usd: c, external_code: code.value || void 0 });
              }
              run(() => api("POST", "/api/customers", body), { okMessage: "تمت إضافة العميل" });
            }
          },
          field("اسم المحل", shop),
          field("المالك", owner),
          field("الهاتف", phone),
          field("العنوان", address),
          isAdmin && field("الفرع", branchSel),
          manager && [field("المندوب", repSel), field("النشرة", listSel), field("سقف الدين ($)", credit), field("رمز الأمين", code)],
          h("button", { class: "primary", type: "submit" }, "إضافة")
        )
      ));
    }
    if (manager) {
      if (!branches.some((b) => b.id === importBranch)) importBranch = branches[0]?.id ?? null;
      const branchPick = isAdmin ? h("label", {}, "الفرع", h(
        "select",
        { onchange: (e) => {
          importBranch = Number(e.target.value);
        } },
        branches.filter((b) => b.is_active).map((b) => h("option", { value: b.id, selected: b.id === importBranch }, b.name))
      )) : null;
      main.append(importCard({
        title: "استيراد عملاء من ملف",
        hint: "العمود المطلوب: اسم المحل. «المندوب» = اسم دخول المندوب، و«النشرة» = اسم نشرة موجودة، و«سقف الدين» بالدولار. إعادة رفع نفس الملف تحدّث العملاء (بحسب رمز الأمين) ولا تكرّرهم. الخانة الفارغة (أو غياب العمود) لا تغيّر القيمة الحالية.",
        templateName: "نموذج-العملاء.csv",
        templateRows: [
          ["اسم المحل", "المالك", "الهاتف", "العنوان", "رمز الأمين", "المندوب", "النشرة", "سقف الدين"],
          ["سوبرماركت النور", "وسام", "0933000000", "دمشق - المزة", "12128248", "ahmad.s", "نشرة الجملة", "1000"]
        ],
        parse: customersFromFile,
        send: (rows) => api("POST", "/api/customers/import", { rows, ...isAdmin ? { branch_id: importBranch } : {} }),
        extra: branchPick
      }));
    }
  }

  // views/stock.js
  var warehouseLabel = (w, showBranch) => w.type === "branch" ? `مستودع الفرع${showBranch ? ` — ${w.branch_name}` : ""}` : `سيارة ${w.rep_name || ""}${showBranch ? ` — ${w.branch_name}` : ""}`;
  var selectedWh = null;
  async function viewStock(main, { me }) {
    const [{ warehouses }, { products }] = await Promise.all([api("GET", "/api/warehouses"), api("GET", "/api/products")]);
    if (!warehouses.length) return main.append(card("المخزون", h("p", { class: "muted" }, "لا توجد مستودعات.")));
    if (!warehouses.some((w) => w.id === selectedWh)) {
      selectedWh = (warehouses.find((w) => w.type === "branch") || warehouses[0]).id;
    }
    const showBranch = me.role === "admin";
    const byId = new Map(products.map((p) => [p.id, p]));
    const { warehouse, stock, quantities_hidden: hidden } = await api("GET", `/api/stock?warehouse_id=${selectedWh}`);
    const movements = hidden ? null : (await api("GET", `/api/stock/movements?warehouse_id=${selectedWh}&limit=50`)).movements;
    const picker = h(
      "select",
      { onchange: (e) => {
        selectedWh = Number(e.target.value);
        state.refresh();
      } },
      warehouses.map((w) => h("option", { value: w.id, selected: w.id === selectedWh }, warehouseLabel(w, showBranch)))
    );
    main.append(card(
      "المخزون",
      warehouses.length > 1 ? h("div", { class: "row" }, field("المستودع", picker)) : h("p", { class: "muted" }, warehouseLabel(warehouse, showBranch)),
      hidden ? h("p", { class: "muted" }, "للحفاظ على دقة الجرد، تظهر المواد المتوفرة بدون كميات.") : null,
      hidden ? table(
        ["المادة", "الحالة"],
        stock.map((s2) => h("tr", {}, h("td", {}, s2.name), h("td", {}, h("span", { class: "badge ok" }, "متوفر")))),
        { empty: "لا توجد مواد بالسيارة." }
      ) : table(
        ["المادة", "الكمية"],
        stock.map((s2) => h("tr", {}, h("td", {}, s2.name), h("td", {}, qtyText(s2.qty_base, s2.base_unit, byId.get(s2.product_id)?.units)))),
        { empty: "المستودع فارغ." }
      )
    ));
    if (can.stockStaff(me.role) && !(warehouse.type === "van" && me.role === "storekeeper")) {
      const actions = [
        ...warehouse.type === "branch" ? [["receive", "إدخال بضاعة (استلام/شراء)"]] : [],
        ["adjust", "تسوية جرد (تحديد الكمية الفعلية)"],
        ["damage", "تالف / فاقد (إنقاص)"]
      ];
      const actionSel = h("select", {}, actions.map(([k, label]) => h("option", { value: k }, label)));
      const note = h("input", { placeholder: "ملاحظة / السبب" });
      const holder = h("div");
      let editor;
      const mount = () => {
        const a = actionSel.value;
        editor = itemsEditor(products, { allowZero: a === "adjust", label: a === "adjust" ? "الكمية الفعلية" : "الكمية" });
        holder.replaceChildren(editor.node);
      };
      actionSel.addEventListener("change", mount);
      mount();
      main.append(card(
        "عملية على هذا المستودع",
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              let items;
              try {
                items = editor.getItems();
              } catch (err) {
                return flash(err.message);
              }
              const a = actionSel.value;
              if (a === "damage" && note.value.trim().length < 2) return flash("اكتب سبب التالف/الفاقد");
              if (a === "adjust" && !window.confirm("سيُغيَّر المخزون ليطابق الكميات التي كتبتها. متابعة؟")) return;
              run(() => api("POST", `/api/stock/${a}`, { warehouse_id: selectedWh, items, note: note.value || void 0 }), {
                okMessage: (r) => a === "adjust" ? `تمت التسوية (${r.changes.length} مادة تغيّرت)` : "تم الحفظ"
              });
            }
          },
          h("div", { class: "grid" }, field("نوع العملية", actionSel), field("ملاحظة", note)),
          holder,
          h("button", { class: "primary", type: "submit" }, "تنفيذ")
        )
      ));
    }
    if (movements) main.append(card(
      "آخر الحركات",
      table(
        ["الوقت", "الحركة", "المادة", "الكمية", "بواسطة", "ملاحظة"],
        movements.map((m) => h(
          "tr",
          {},
          h("td", {}, fmtTime(m.created_at)),
          h("td", {}, MOVEMENT_LABELS[m.type] || m.type),
          h("td", {}, m.product_name),
          h("td", { class: m.qty_base < 0 ? "neg" : "pos", dir: "ltr" }, `${m.qty_base > 0 ? "+" : ""}${fmtQty(m.qty_base)} ${m.base_unit}`),
          h("td", {}, m.user_name || "—"),
          h("td", {}, m.note || "—")
        )),
        { empty: "لا توجد حركات بعد." }
      )
    ));
  }
  var openSessionId = null;
  var MANAGER_ROLES = ["admin", "branch_manager"];
  var varianceText = (v) => `${v.name}: النظام ${fmtQty(v.expected)} والجرد ${fmtQty(v.counted)} (فرق ${v.variance > 0 ? "+" : ""}${fmtQty(v.variance)})`;
  var mismatchText = (m) => `${m.name}: المندوب ادّعى ${fmtQty(m.rep_counted)} والفعلي ${fmtQty(m.verified)}`;
  async function viewLoading(main, { me }) {
    const staff = can.stockStaff(me.role);
    const isRep = me.role === "rep";
    const isManager = MANAGER_ROLES.includes(me.role);
    const [{ sessions }, { products }, { warehouses }] = await Promise.all([
      api("GET", "/api/load-sessions"),
      api("GET", "/api/products"),
      api("GET", "/api/warehouses")
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    if (isRep && openSessionId == null) openSessionId = sessions.find((s2) => s2.status === "open")?.id ?? null;
    if (openSessionId != null && !sessions.some((s2) => s2.id === openSessionId)) openSessionId = null;
    const stage = (s2) => {
      if (s2.status === "closed") return "مغلقة";
      if (s2.evening_submitted) return "بانتظار التحقق";
      if (s2.morning_confirmed) return "بعد جرد الصباح";
      return "بانتظار جرد الصباح";
    };
    main.append(card(
      isRep ? "جلستي" : "جلسات التحميل",
      table(
        ["#", "المندوب", "التاريخ", "المرحلة", ""],
        sessions.map((s2) => h(
          "tr",
          { class: s2.id === openSessionId ? "sel" : "" },
          h("td", {}, String(s2.id)),
          h("td", {}, s2.rep_name),
          h("td", {}, s2.session_date),
          h("td", {}, h("span", { class: s2.status === "open" ? "badge ok" : "badge off" }, stage(s2))),
          h("td", {}, h("button", { class: "link", onclick: () => {
            openSessionId = s2.id;
            state.refresh();
          } }, "فتح"))
        )),
        { empty: isRep ? "لا توجد جلسة بعد. اطلب من أمين المخزن تحميل سيارتك." : "لا توجد جلسات بعد." }
      )
    ));
    if (openSessionId != null) {
      const { session, items } = await api("GET", `/api/load-sessions/${openSessionId}`);
      const open = session.status === "open";
      const inputs = /* @__PURE__ */ new Map();
      const can_morning = open && (isRep ? !session.morning_confirmed : staff && !session.morning_confirmed);
      const can_evening_rep = open && isRep && session.morning_confirmed && !session.evening_submitted;
      const can_verify = open && staff && session.morning_confirmed;
      const showInputs = can_morning || can_evening_rep || can_verify || open && isManager;
      const rows = items.map((it) => {
        const p = byId.get(it.product_id);
        const unit = h("select", {}, (p?.units || [{ id: 0, name: it.base_unit, factor_to_base: 1 }]).map((u) => h("option", { value: u.id }, unitLabel(u, it.base_unit))));
        const qty = h("input", { type: "text", inputmode: "decimal", size: 7, placeholder: "الكمية" });
        inputs.set(it.product_id, { unit, qty, name: it.name });
        return h(
          "tr",
          {},
          h("td", {}, it.name),
          // الأرقام للمدراء فقط (الخادم لا يرسلها لغيرهم أصلاً)
          isManager && h("td", {}, qtyText(it.loaded_qty_base, it.base_unit, p?.units)),
          isManager && h("td", {}, qtyText(it.van_qty, it.base_unit, p?.units)),
          isManager && h("td", {}, it.counted_morning == null ? "—" : fmtQty(it.counted_morning)),
          isManager && h("td", {}, it.rep_counted_evening == null ? "—" : fmtQty(it.rep_counted_evening)),
          isManager && h("td", {}, it.counted_evening == null ? "—" : fmtQty(it.counted_evening)),
          showInputs && h("td", {}, h("div", { class: "row tight" }, qty, unit))
        );
      });
      const readCounts = () => {
        const counts = [];
        for (const [productId, { unit, qty, name }] of inputs) {
          const q = num(qty.value);
          if (!Number.isFinite(q) || q < 0) throw new Error(`اكتب الكمية الفعلية للمادة «${name}» (اكتب 0 إن لم يوجد منها شيء)`);
          counts.push({ product_id: productId, unit_id: Number(unit.value), qty: q });
        }
        return counts;
      };
      const countAction = (path, { confirm: confirm2, extra, okMessage }) => () => {
        let counts;
        try {
          counts = readCounts();
        } catch (err) {
          return flash(err.message);
        }
        if (confirm2 && !window.confirm(confirm2)) return;
        run(() => api("POST", `/api/load-sessions/${session.id}/${path}`, { counts, ...extra ? extra() : {} }), { okMessage });
      };
      const giveBack = h("input", { type: "checkbox" });
      const noRep = h("input", { type: "checkbox" });
      const btns = [];
      if (can_morning) {
        btns.push(h("button", {
          class: "primary",
          type: "button",
          onclick: countAction("confirm-morning", {
            confirm: isRep ? "بعد التسجيل لا يمكنك تعديل الجرد. هل الأرقام صحيحة؟" : null,
            okMessage: (r) => r.variances?.length ? { kind: "err", message: `سُجّل الجرد وفيه فروقات: ${r.variances.map(varianceText).join(" | ")}` } : isRep ? "تم تسجيل جرد الصباح. بالتوفيق!" : "تم تسجيل جرد الصباح."
          })
        }, isRep ? "تسجيل جرد الصباح" : "تسجيل جرد الصباح نيابة عن المندوب"));
      }
      if (can_evening_rep) {
        btns.push(h("button", {
          class: "primary",
          type: "button",
          onclick: countAction("submit-evening", {
            confirm: "بعد التسجيل لا يمكنك تعديل الجرد. هل الأرقام صحيحة؟",
            okMessage: "تم تسجيل جرد المساء. بانتظار تحقق أمين المخزن من السيارة."
          })
        }, "تسجيل جرد المساء"));
      }
      if (can_verify) {
        btns.push(h("button", {
          class: "danger",
          type: "button",
          onclick: countAction("close", {
            confirm: "سيُغلق الجلسة ويُعتمد هذا الجرد نهائياً. متابعة؟",
            extra: () => ({ return_to_branch: giveBack.checked, without_rep: noRep.checked }),
            okMessage: (r) => r.variances?.length || r.rep_mismatch?.length ? { kind: "err", message: `أُغلقت الجلسة. ${(r.variances || []).map(varianceText).join(" | ")} ${(r.rep_mismatch || []).map(mismatchText).join(" | ")}` } : "أُغلقت الجلسة وتم اعتماد الجرد."
          })
        }, "اعتماد الجرد وإغلاق الجلسة"));
      }
      if (open && isManager) {
        btns.push(h("button", {
          class: "secondary",
          type: "button",
          onclick: countAction("spot-check", {
            okMessage: (r) => r.variances.length ? { kind: "err", message: `جرد مفاجئ، فروقات: ${r.variances.map(varianceText).join(" | ")}` } : "جرد مفاجئ: مطابق للنظام."
          })
        }, "جرد مفاجئ (بدون إغلاق)"));
      }
      const status = [];
      if (isRep && open && session.evening_submitted) status.push(h("p", { class: "flash ok" }, "سجّلت جرد المساء. بانتظار تحقق أمين المخزن من السيارة."));
      if (isRep && open && session.morning_confirmed && !session.evening_submitted) status.push(h("p", { class: "muted" }, "تم تسجيل جرد الصباح ✓. عند انتهاء اليوم اجرد السيارة وسجّل جرد المساء."));
      if (can_verify && !session.evening_submitted) status.push(h("p", { class: "muted" }, "المندوب لم يسجّل جرد المساء بعد."));
      if (!open) status.push(h("p", { class: "muted" }, `أُغلقت الجلسة: ${fmtTime(session.closed_at)}`));
      const hint = open && showInputs ? isManager ? "أنت مدير: ترى الأرقام. للتحقق الأعمى اكتب الكميات التي تعدّها فعلياً." : "اجرد السيارة فعلياً واكتب ما تجده لكل مادة. لا تظهر لك الكميات المتوقعة عمداً، حتى يكون الجرد دقيقاً." : null;
      main.append(card(
        `جلسة #${session.id} — ${session.rep_name} — ${session.session_date}`,
        status,
        hint ? h("p", { class: "muted" }, hint) : null,
        h(
          "table",
          {},
          h("thead", {}, h("tr", {}, [
            "المادة",
            ...isManager ? ["المحمَّل اليوم", "المتوقع بالسيارة", "جرد الصباح", "جرد المندوب (مساءً)", "الجرد المؤكَّد"] : [],
            showInputs && "الكمية الفعلية"
          ].filter(Boolean).map((t) => h("th", {}, t)))),
          h("tbody", {}, rows)
        ),
        btns.length ? h("div", { class: "row" }, btns) : null,
        can_verify ? h(
          "div",
          { class: "row" },
          h("label", { class: "check" }, giveBack, "إرجاع المتبقي إلى مستودع الفرع"),
          !session.evening_submitted ? h("label", { class: "check" }, noRep, "المندوب غير موجود (إغلاق بدون جرده)") : null
        ) : null
      ));
    }
    if (staff) {
      const vans = warehouses.filter((w) => w.type === "van" && w.rep_id && w.is_active);
      const repSel = h(
        "select",
        { required: true },
        h("option", { value: "" }, "— اختر المندوب —"),
        vans.map((v) => h("option", { value: v.rep_id }, `${v.rep_name}${me.role === "admin" ? ` (${v.branch_name})` : ""}`))
      );
      const note = h("input", { placeholder: "اختياري" });
      const editor = itemsEditor(products);
      main.append(card(
        "تحميل سيارة جديد",
        h("p", { class: "muted" }, "تُخصم الكميات من مستودع الفرع وتُضاف لسيارة المندوب. إن كانت الكمية غير كافية يُرفض الطلب كله."),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              let items;
              try {
                items = editor.getItems();
              } catch (err) {
                return flash(err.message);
              }
              run(async () => {
                const r = await api("POST", "/api/load-sessions", { rep_id: Number(repSel.value), items, note: note.value || void 0 });
                openSessionId = r.id;
              }, { okMessage: "تم تحميل السيارة. اطلب من المندوب جرد الصباح." });
            }
          },
          h("div", { class: "grid" }, field("المندوب", repSel), field("ملاحظة", note)),
          editor.node,
          h("button", { class: "primary", type: "submit" }, "تحميل")
        )
      ));
    }
  }
  var KIND_LABELS = {
    morning: "جرد الصباح",
    rep_evening: "جرد المندوب المسائي",
    close: "التحقق والإغلاق",
    spot_check: "جرد مفاجئ"
  };
  async function viewVariances(main) {
    const { events } = await api("GET", "/api/variances");
    main.append(card(
      "تقرير الفروقات",
      h("p", { class: "muted" }, "كل جرد ظهر فيه فرق مع النظام، أو اختلف فيه جرد المندوب عن الجرد المؤكَّد. الفروقات السالبة = نقص."),
      table(
        ["الوقت", "النوع", "المندوب", "بواسطة", "التفاصيل"],
        events.map((e) => h(
          "tr",
          {},
          h("td", {}, fmtTime(e.at)),
          h("td", {}, KIND_LABELS[e.kind] || e.kind, e.without_rep ? " (بدون المندوب)" : ""),
          h("td", {}, e.rep_name),
          h("td", {}, e.by_name || "—"),
          h(
            "td",
            { class: "wrap" },
            e.variances.map((v) => h("div", { class: v.variance < 0 ? "neg" : "pos" }, varianceText(v))),
            e.rep_mismatch.map((m) => h("div", { class: "neg" }, mismatchText(m)))
          )
        )),
        { empty: "لا توجد فروقات مسجّلة. 👍" }
      )
    ));
  }

  // views/sales.js
  var SELLERS = ["admin", "branch_manager", "rep"];
  var FINANCE = ["admin", "branch_manager", "accountant"];
  var MANAGERS = ["admin", "branch_manager"];
  var METHOD = { cash: "نقداً", transfer: "حوالة", cheque: "شيك", journal: "سند قيد" };
  var JOURNAL_ROLES = ["admin", "accountant"];
  var JOURNAL_HINT = "سند القيد له طرفان: دائن = العميل الحالي (ينقص دينه بالمبلغ)، ومدين = حساب المستلم (يزيد دينه بنفس المبلغ). مثال: فاتورة 100$ يدفع العميل 50$ ويُرحَّل الباقي لحساب المستلم. لا يدخل مال ولا ذمة مندوب. السبب إلزامي، ويظهر السند بكشف حساب الطرفين وبسجل العمليات.";
  var methodOptions = (role) => Object.entries(METHOD).filter(([k]) => k !== "journal" || JOURNAL_ROLES.includes(role));
  var TERMS = { cash: "نقدي", credit: "آجل" };
  var uuid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  var select = (options, value) => h("select", {}, options.map(([v, t]) => h("option", { value: v, ...String(v) === String(value) ? { selected: true } : {} }, t)));
  function rateBanner(rate) {
    if (rate.old_scale) return h("p", { class: "flash err" }, `آخر سعر صرف محفوظ بالقيمة القديمة للليرة (قبل حذف الصفرين) ومرفوض. حدّد سعر اليوم بالقيمة الجديدة (بين ${rate.range[0]} و${rate.range[1]}).`);
    if (!rate.rate) {
      return h("p", { class: "flash err" }, "لا يوجد سعر صرف حديث للدولار، ولا يمكن إصدار فواتير أو قبض دفعات حتى يحدده المحاسب.");
    }
    if (rate.carried) {
      return h("p", { class: "flash warn" }, `لم يُحدَّد سعر اليوم بعد، فنستعمل آخر سعر (${rate.rate_date}): 1 $ = ${fmtQty(rate.rate)} ل.س. العمل مستمر، والمحاسب يحدّث السعر عند توفره.`);
    }
    return h("p", { class: "flash ok" }, `سعر صرف اليوم: 1 $ = ${fmtQty(rate.rate)} ل.س${rate.source === "auto" ? " (تلقائي)" : ""}`);
  }
  var balanceLine = (b) => {
    const parts = [];
    for (const cur of ["USD", "SYP"]) if (b.outstanding[cur]) parts.push(`عليه ${money(b.outstanding[cur], cur)}`);
    for (const cur of ["USD", "SYP"]) if (b.credit[cur]) parts.push(`له رصيد ${money(b.credit[cur], cur)}`);
    const limit = `سقف الدين ${money(b.credit_limit_usd, "USD")}`;
    const avail = b.available_usd != null ? ` — المتاح للدين الآن ${money(b.available_usd, "USD")}` : "";
    return `${parts.length ? parts.join("، ") : "لا دين عليه"} — ${limit}${avail}`;
  };
  var openInvoice = null;
  async function viewInvoices(main, { me }) {
    const sells = SELLERS.includes(me.role);
    const [cust, prods, rate, list] = await Promise.all([
      sells ? cachedGet("/api/customers") : { customers: [] },
      sells ? cachedGet("/api/products") : { products: [] },
      cachedGet("/api/rates/current"),
      cachedGet("/api/invoices")
    ]);
    main.append(rateBanner(rate));
    if (sells) {
      const customers = cust.customers.filter((c) => c.is_active);
      const customerSel = h(
        "select",
        { required: true },
        h("option", { value: "" }, "— اختر العميل —"),
        customers.map((c) => h("option", { value: c.id }, c.shop_name))
      );
      const info = h("div", { class: "muted", "data-draft-skip": true });
      customerSel.addEventListener("change", async () => {
        info.textContent = "";
        if (!customerSel.value) return;
        try {
          info.textContent = balanceLine((await api("GET", `/api/customers/${customerSel.value}/balance`)).balance);
        } catch {
        }
      });
      const currency = select([["USD", "دولار $"], ["SYP", "ليرة سورية"]], "USD");
      const terms = select([["cash", "نقدي (يدفع كامل المبلغ)"], ["credit", "آجل (دين)"]], "cash");
      const paid = h("input", { type: "text", inputmode: "decimal", placeholder: "اتركه فارغاً = كامل المبلغ للنقدي، صفر للآجل" });
      const method = select(Object.entries(METHOD).filter(([k]) => k !== "journal"), "cash");
      const paper = h("input", { type: "text", maxlength: 40, placeholder: "اختياري" });
      const notes = h("input", { type: "text", maxlength: 500, placeholder: "اختياري" });
      const override = MANAGERS.includes(me.role) ? h("label", { class: "check" }, h("input", { type: "checkbox" }), "السماح بتجاوز سقف الدين (قرار المدير)") : null;
      const editor = itemsEditor(prods.products);
      let invUuid = uuid();
      main.append(card(
        "فاتورة جديدة",
        h("p", { class: "muted" }, "تُصدر الفاتورة مباشرة على الخادم عند الضغط على «إصدار الفاتورة» وتحتاج اتصالاً بالإنترنت. ما تكتبه قبل الإصدار يُحفظ كمسودة فقط."),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              let items;
              try {
                items = editor.getItems();
              } catch (err) {
                return flash(err.message);
              }
              const body = {
                syp_scale: "new",
                client_uuid: invUuid,
                customer_id: Number(customerSel.value),
                currency: currency.value,
                payment_terms: terms.value,
                items,
                payment_method: method.value,
                paper_no: paper.value || void 0,
                notes: notes.value || void 0
              };
              if (paid.value.trim()) {
                const p = toMinor(paid.value);
                if (!Number.isFinite(p) || p < 0) return flash("المبلغ المدفوع غير صالح");
                body.paid_amount = p;
              } else if (terms.value === "credit") body.paid_amount = 0;
              if (override?.firstChild.checked) body.override_credit = true;
              if (!confirm("إصدار الفاتورة؟ بعد الإصدار لا يمكن تعديلها.")) return;
              run(async () => {
                const r = await api("POST", "/api/invoices", body);
                invUuid = uuid();
                return r;
              }, {
                okMessage: (r) => `تم إصدار الفاتورة ${r.invoice.invoice_no} — المجموع ${money(r.invoice.total, r.invoice.currency)}`
              });
            }
          },
          h(
            "div",
            { class: "grid-form" },
            field("العميل", customerSel),
            field("العملة", currency),
            field("طريقة الدفع", terms)
          ),
          info,
          h("h3", {}, "المواد"),
          editor.node,
          h(
            "div",
            { class: "grid-form" },
            field("المبلغ المدفوع الآن", paid),
            field("طريقة القبض", method),
            field("رقم الفاتورة الورقية", paper),
            field("ملاحظات", notes)
          ),
          override,
          h("button", { class: "primary", type: "submit", disabled: !rate.rate }, "إصدار الفاتورة")
        )
      ));
    }
    if (openInvoice) {
      try {
        const inv = (await api("GET", `/api/invoices/${openInvoice}`)).invoice;
        main.append(invoiceCard(inv, me));
      } catch {
        openInvoice = null;
      }
    }
    main.append(card(
      "الفواتير",
      table(
        ["الرقم", "العميل", "الوقت", "المجموع", "المتبقي", "الحالة", ""],
        list.invoices.map((i) => h(
          "tr",
          {},
          h("td", {}, i.invoice_no),
          h("td", {}, i.shop_name),
          h("td", {}, fmtTime(i.created_at)),
          h("td", {}, money(i.total, i.currency)),
          h("td", {}, i.status === "issued" ? money(i.total - i.returned_total - i.paid, i.currency) : "—"),
          h("td", {}, i.status === "cancelled" ? h("span", { class: "badge off" }, "ملغاة") : i.needs_review ? h("span", { class: "badge off" }, "تحتاج مراجعة") : h("span", { class: "badge ok" }, "صادرة")),
          h("td", {}, h("button", { class: "link", onclick: () => {
            openInvoice = i.id;
            state.refresh();
          } }, "عرض"))
        )),
        { empty: "لا توجد فواتير بعد" }
      )
    ));
  }
  function invoiceCard(inv, me) {
    return h(
      "section",
      { class: "card invoice-print" },
      h(
        "div",
        { class: "row" },
        h("h2", {}, `فاتورة ${inv.invoice_no}${inv.status === "cancelled" ? " (ملغاة)" : ""}`),
        h("button", { class: "secondary", onclick: () => window.print() }, "طباعة"),
        h("button", { class: "link", onclick: () => {
          openInvoice = null;
          state.refresh();
        } }, "إغلاق")
      ),
      h("p", {}, [`${inv.branch_name} — العميل: ${inv.shop_name}`, inv.owner_name ? ` (${inv.owner_name})` : "", ` — المندوب: ${inv.rep_name || "—"}`]),
      h("p", { class: "muted" }, [fmtTime(inv.created_at), ` — ${TERMS[inv.payment_terms]}`, inv.paper_no ? ` — الورقية: ${inv.paper_no}` : "", ` — التعادل ${fmtQty(inv.syp_per_usd)}${inv.rate_carried ? " (سعر مرحَّل من يوم سابق)" : ""}`]),
      inv.needs_review && h("p", { class: "flash err" }, inv.review_note),
      inv.status === "cancelled" && h("p", { class: "flash err" }, `سبب الإلغاء: ${inv.cancel_reason}`),
      table(["المادة", "الوحدة", "الكمية", "السعر", "الخصم", "المجموع"], inv.items.map((it) => h(
        "tr",
        {},
        h("td", {}, it.product_name),
        h("td", {}, it.unit_name),
        h("td", {}, fmtQty(it.qty)),
        h("td", {}, money(it.unit_price, inv.currency)),
        h("td", {}, it.discount_amount ? money(it.discount_amount, inv.currency) : "—"),
        h("td", {}, money(it.line_total, inv.currency))
      ))),
      h("p", {}, [h("strong", {}, `المجموع: ${money(inv.total, inv.currency)}`), ` — ${inv.returned_total ? `المرتجع ${money(inv.returned_total, inv.currency)} — ` : ""}المدفوع ${money(inv.paid, inv.currency)} — المتبقي ${money(inv.balance, inv.currency)}`]),
      h(
        "div",
        { class: "row no-print" },
        MANAGERS.includes(me.role) && inv.needs_review && h("button", { class: "secondary", onclick: () => run(() => api("POST", `/api/invoices/${inv.id}/approve`), { okMessage: "تمت الموافقة" }) }, "موافقة على التجاوز"),
        MANAGERS.includes(me.role) && inv.status === "issued" && h("button", { class: "danger", onclick: () => {
          const reason = prompt("سبب إلغاء الفاتورة (سيعود المخزون للمستودع):");
          if (reason) run(() => api("POST", `/api/invoices/${inv.id}/cancel`, { reason }), { okMessage: "أُلغيت الفاتورة وأُعيد المخزون" });
        } }, "إلغاء الفاتورة")
      )
    );
  }
  var acctCustomer = "";
  var installmentInvoice = null;
  async function viewAccounts(main, { me }) {
    const [cust, rate] = await Promise.all([api("GET", "/api/customers"), api("GET", "/api/rates/current")]);
    main.append(rateBanner(rate));
    const sel = h(
      "select",
      {},
      h("option", { value: "" }, "— اختر العميل —"),
      cust.customers.map((c) => h("option", { value: c.id, ...String(c.id) === acctCustomer ? { selected: true } : {} }, c.shop_name))
    );
    sel.addEventListener("change", () => {
      acctCustomer = sel.value;
      installmentInvoice = null;
      state.refresh();
    });
    main.append(card("حساب العميل", field("العميل", sel)));
    if (!acctCustomer) return;
    const st = await api("GET", `/api/customers/${acctCustomer}/statement`);
    main.append(card(`وضع ${st.customer.shop_name}`, h("p", {}, balanceLine(st.balance))));
    const currency = select([["USD", "دولار $"], ["SYP", "ليرة سورية"]], "USD");
    const amount = h("input", { type: "text", inputmode: "decimal", required: true });
    const method = select(methodOptions(me.role), "cash");
    const note = h("input", { type: "text", maxlength: 300, placeholder: "اختياري" });
    const hint = h("p", { class: "muted" });
    const thisCust = cust.customers.find((c) => String(c.id) === acctCustomer);
    const receiverOptions = () => cust.customers.filter((c) => c.is_active !== false && String(c.id) !== acctCustomer && c.branch_id === thisCust?.branch_id);
    const receiver = h("select", {}, h("option", { value: "" }, "— اختر حساب المستلم —"), receiverOptions().map((c) => h("option", { value: c.id }, c.shop_name)));
    const receiverField = field("حساب المستلم (مدين)", receiver);
    receiverField.hidden = true;
    method.addEventListener("change", () => {
      const j = method.value === "journal";
      hint.textContent = j ? JOURNAL_HINT : "";
      note.required = j;
      receiver.required = j;
      receiverField.hidden = !j;
      note.placeholder = j ? "سبب القيد أو رقم السند (إلزامي)" : "اختياري";
    });
    let payUuid = uuid();
    main.append(card(
      "تسجيل دفعة",
      h("p", { class: "muted" }, "تُوزَّع الدفعة تلقائياً على الفواتير الأقدم أولاً (نفس العملة ثم العملة الأخرى بسعر اليوم)."),
      h(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const a = toMinor(amount.value);
            if (!Number.isFinite(a) || a <= 0) return flash("المبلغ غير صالح");
            const custName = cust.customers.find((c) => String(c.id) === acctCustomer)?.shop_name || "";
            const jr = method.value === "journal";
            if (jr && !receiver.value) return flash("اختر حساب المستلم");
            const rName = jr ? receiver.selectedOptions[0].textContent : "";
            const ask = jr ? `تأكيد سند قيد؟
دائن: «${custName}» ${money(a, currency.value)}
مدين: «${rName}» ${money(a, currency.value)}
بدون استلام مال.` : `تأكيد قبض ${money(a, currency.value)} من «${custName}»؟
راجع المبلغ (انتبه للأصفار الزائدة).`;
            if (!confirm(ask)) return;
            const body = { syp_scale: "new", client_uuid: payUuid, customer_id: Number(acctCustomer), currency: currency.value, amount: a, method: method.value, note: note.value || void 0, ...jr ? { to_customer_id: Number(receiver.value) } : {} };
            run(async () => {
              const r = await api("POST", "/api/payments", body);
              payUuid = uuid();
              return r;
            }, { okMessage: "سُجّلت الدفعة" });
          }
        },
        h("div", { class: "grid-form" }, field("العملة", currency), field("المبلغ", amount), field("طريقة الدفع", method), receiverField, field("ملاحظة", note)),
        hint,
        h("button", { class: "primary", type: "submit", disabled: !rate.rate }, "تسجيل الدفعة")
      )
    ));
    const inst = st.invoices.find((i) => i.id === installmentInvoice && i.status === "issued");
    if (inst) {
      const left = inst.total - inst.returned_total - inst.paid;
      const iAmount = h("input", { type: "text", inputmode: "decimal", required: true, placeholder: `حتى ${fmtQty(left / 100)}` });
      const iMethod = select(methodOptions(me.role), "cash");
      const iNote = h("input", { type: "text", maxlength: 300, placeholder: "اختياري" });
      const iHint = h("p", { class: "muted" });
      const iReceiver = h("select", {}, h("option", { value: "" }, "— اختر حساب المستلم —"), receiverOptions().map((c) => h("option", { value: c.id }, c.shop_name)));
      const iReceiverField = field("حساب المستلم (مدين)", iReceiver);
      iReceiverField.hidden = true;
      iMethod.addEventListener("change", () => {
        const j = iMethod.value === "journal";
        iHint.textContent = j ? JOURNAL_HINT : "";
        iNote.required = j;
        iReceiver.required = j;
        iReceiverField.hidden = !j;
        iNote.placeholder = j ? "سبب القيد أو رقم السند (إلزامي)" : "اختياري";
      });
      let iUuid = uuid();
      main.append(card(
        `دفع قسط من الفاتورة ${inst.invoice_no}`,
        h("p", {}, `المجموع ${money(inst.total, inst.currency)} — المدفوع ${money(inst.paid, inst.currency)} — المتبقي ${money(left, inst.currency)}. القسط يُسجَّل بعملة الفاتورة ويُخصم كله منها.`),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              const a = toMinor(iAmount.value);
              if (!Number.isFinite(a) || a <= 0) return flash("المبلغ غير صالح");
              if (a > left) return flash(`القسط أكبر من المتبقي (${money(left, inst.currency)})`);
              const jr = iMethod.value === "journal";
              if (jr && !iReceiver.value) return flash("اختر حساب المستلم");
              const ask = jr ? `تأكيد سند قيد على الفاتورة ${inst.invoice_no}؟
دائن: «${thisCust?.shop_name}» ${money(a, inst.currency)}
مدين: «${iReceiver.selectedOptions[0].textContent}» ${money(a, inst.currency)}
يبقى على الفاتورة ${money(left - a, inst.currency)}.` : `تأكيد قسط ${money(a, inst.currency)} على الفاتورة ${inst.invoice_no}؟
يبقى بعده ${money(left - a, inst.currency)}.`;
              if (!confirm(ask)) return;
              const body = { syp_scale: "new", client_uuid: iUuid, customer_id: Number(acctCustomer), invoice_id: inst.id, currency: inst.currency, amount: a, method: iMethod.value, note: iNote.value || void 0, ...jr ? { to_customer_id: Number(iReceiver.value) } : {} };
              run(async () => {
                const r = await api("POST", "/api/payments", body);
                iUuid = uuid();
                installmentInvoice = null;
                return r;
              }, { okMessage: "سُجّل القسط" });
            }
          },
          h("div", { class: "grid-form" }, field("مبلغ القسط", iAmount), field("طريقة الدفع", iMethod), iReceiverField, field("ملاحظة", iNote)),
          iHint,
          h(
            "div",
            { class: "row" },
            h("button", { class: "primary", type: "submit", disabled: !rate.rate }, "تسجيل القسط"),
            h("button", { class: "secondary", type: "button", onclick: () => {
              iAmount.value = String(left / 100);
            } }, "تسديد كامل المتبقي"),
            h("button", { class: "secondary", type: "button", onclick: () => {
              installmentInvoice = null;
              state.refresh();
            } }, "إلغاء")
          )
        )
      ));
    }
    main.append(card(
      "الفواتير",
      table(["الرقم", "الوقت", "المجموع", "المدفوع", "المتبقي", "الحالة", ""], st.invoices.map((i) => {
        const left = i.total - i.returned_total - i.paid;
        return h(
          "tr",
          {},
          h("td", {}, i.kind === "journal" ? `${i.invoice_no} (سند قيد)` : i.invoice_no),
          h("td", {}, fmtTime(i.created_at)),
          h("td", {}, money(i.total, i.currency)),
          h("td", {}, i.status === "issued" ? money(i.paid, i.currency) : "—"),
          h("td", {}, i.status === "issued" ? money(left, i.currency) : "—"),
          h("td", {}, i.status === "issued" ? left <= 0 ? "مسدّدة" : i.paid > 0 ? "مسدّدة جزئياً" : i.kind === "journal" ? "قيد مدين" : "صادرة" : "ملغاة"),
          h("td", {}, i.status === "issued" && left > 0 && h("button", { class: "link", onclick: () => {
            installmentInvoice = i.id;
            state.refresh();
          } }, "دفع قسط"))
        );
      }), { empty: "لا توجد فواتير" })
    ));
    main.append(card(
      "الدفعات",
      table(["الوقت", "المبلغ", "الطريقة", "القابض", "ملاحظة", ""], st.payments.map((p) => h(
        "tr",
        { class: p.voided_at ? "muted" : "" },
        h("td", {}, fmtTime(p.created_at)),
        h("td", {}, money(p.amount, p.currency)),
        h("td", {}, METHOD[p.method]),
        h("td", {}, p.collected_by_name || "—"),
        h("td", {}, p.voided_at ? "ملغاة" : p.method === "journal" ? `${p.voucher_no} ← ${p.to_customer_name}: ${p.note || ""}` : p.note || ""),
        h("td", {}, FINANCE.includes(me.role) && !p.voided_at && h("button", { class: "link", onclick: () => {
          const reason = prompt("سبب إلغاء الدفعة:");
          if (reason) run(() => api("POST", `/api/payments/${p.id}/void`, { reason }), { okMessage: "أُلغيت الدفعة" });
        } }, "إلغاء"))
      )), { empty: "لا توجد دفعات" })
    ));
  }
  var ledgerRep = null;
  var LEDGER_TYPES = { collection: "قبض من عميل", void_collection: "إلغاء قبض", handover: "تسليم للشركة", shortage: "عجز عليه", waive: "إعفاء" };
  async function viewLedger(main, { me }) {
    let repId;
    if (me.role === "rep") repId = me.id;
    else {
      const { reps } = await api("GET", "/api/rep-ledger/balances");
      main.append(card(
        "ذمم المندوبين",
        h("p", { class: "muted" }, "الذمة = ما قبضه المندوب ولم يسلّمه للشركة بعد."),
        table(["المندوب", "بالدولار", "بالليرة", ""], reps.map((r) => h(
          "tr",
          { class: ledgerRep === r.rep_id ? "sel" : "" },
          h("td", {}, r.full_name),
          h("td", {}, money(r.usd, "USD")),
          h("td", {}, money(r.syp, "SYP")),
          h("td", {}, h("button", { class: "link", onclick: () => {
            ledgerRep = r.rep_id;
            state.refresh();
          } }, "فتح"))
        ))),
        { empty: "لا يوجد مندوبون" }
      ));
      repId = ledgerRep;
      if (!repId) return;
    }
    const data = await api("GET", `/api/rep-ledger${me.role === "rep" ? "" : `?rep_id=${repId}`}`);
    main.append(card(
      "الذمة الحالية",
      h("p", {}, [h("strong", {}, `بالدولار: ${money(data.balances.USD, "USD")}`), "   —   ", h("strong", {}, `بالليرة: ${money(data.balances.SYP, "SYP")}`)])
    ));
    const action = (type, title, needNote) => {
      const cur = select([["USD", "دولار $"], ["SYP", "ليرة سورية"]], "USD");
      const amt = h("input", { type: "text", inputmode: "decimal", required: true });
      const note = h("input", { type: "text", maxlength: 300, required: needNote, placeholder: needNote ? "السبب (مطلوب)" : "اختياري" });
      return card(title, h(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const a = toMinor(amt.value);
            if (!Number.isFinite(a) || a <= 0) return flash("المبلغ غير صالح");
            run(() => api("POST", `/api/rep-ledger/${type}`, { syp_scale: "new", rep_id: repId, currency: cur.value, amount: a, note: note.value || void 0 }), { okMessage: "تم التسجيل" });
          }
        },
        h("div", { class: "grid-form" }, field("العملة", cur), field("المبلغ", amt), field("ملاحظة", note)),
        h("button", { class: "primary", type: "submit" }, "تسجيل")
      ));
    };
    if (FINANCE.includes(me.role)) main.append(action("handover", "استلام نقد من المندوب (ينقص ذمته)", false));
    if (MANAGERS.includes(me.role)) {
      main.append(action("shortage", "تسجيل عجز على المندوب (يزيد ذمته)", true));
      main.append(action("waive", "إعفاء من جزء من الذمة", true));
    }
    main.append(card("الحركات", table(
      ["الوقت", "النوع", "المبلغ", "ملاحظة", "بواسطة"],
      data.entries.map((e) => h(
        "tr",
        {},
        h("td", {}, fmtTime(e.created_at)),
        h("td", {}, LEDGER_TYPES[e.type]),
        h("td", { class: e.amount < 0 ? "pos" : "" }, money(e.amount, e.currency)),
        h("td", {}, e.note || ""),
        h("td", {}, e.created_by_name || "—")
      )),
      { empty: "لا توجد حركات" }
    )));
  }
  async function viewRates(main, { me }) {
    const canSetRate = FINANCE.includes(me.role);
    const canDiscount = ["admin", "accountant"].includes(me.role);
    const [cur, rates, disc, lists, cats, prods, cust] = await Promise.all([
      api("GET", "/api/rates/current"),
      api("GET", "/api/rates"),
      api("GET", "/api/discounts"),
      api("GET", "/api/price-lists"),
      api("GET", "/api/categories"),
      api("GET", "/api/products"),
      api("GET", "/api/customers")
    ]);
    main.append(rateBanner(cur));
    if (canSetRate) {
      const rate = h("input", { type: "text", inputmode: "decimal", required: true, placeholder: "ليرة لكل دولار" });
      main.append(card(
        "تحديد سعر صرف اليوم",
        h("p", { class: "muted" }, "لا يتوقف العمل إذا لم تحدده: يُستعمل آخر سعر لمدة 3 أيام كحد أقصى، والفواتير بسعر مرحَّل تُعلَّم بذلك. السعر اليدوي يتقدم دائماً على التلقائي."),
        h("form", {
          class: "row",
          onsubmit: (e) => {
            e.preventDefault();
            const r = num(rate.value);
            if (!Number.isFinite(r) || r <= 0) return flash("سعر الصرف غير صالح");
            if (cur.range && (r < cur.range[0] || r > cur.range[1])) return flash(`سعر الصرف يجب أن يكون بالقيمة الجديدة للليرة (بين ${cur.range[0]} و${cur.range[1]}).`);
            run(() => api("POST", "/api/rates", { syp_per_usd: r }), { okMessage: "تم تحديد سعر اليوم" });
          }
        }, field("1 دولار = كم ليرة", rate), h("button", { class: "primary", type: "submit" }, "حفظ")),
        table(["التاريخ", "السعر", "المصدر"], rates.rates.slice(0, 10).map((r) => h("tr", {}, h("td", {}, r.rate_date), h("td", {}, fmtQty(r.syp_per_usd)), h("td", {}, r.source === "auto" ? "تلقائي" : r.set_by_name || "يدوي"))))
      ));
    }
    if (canDiscount) {
      const opt = (items, label) => [h("option", { value: "" }, label), items.map((i) => h("option", { value: i.id }, i.name ?? i.shop_name))];
      const name = h("input", { type: "text", required: true, maxlength: 80 });
      const type = select([["percent", "نسبة مئوية %"], ["fixed", "مبلغ ثابت على البند"]], "percent");
      const value = h("input", { type: "text", inputmode: "decimal", required: true });
      const fcur = select([["USD", "دولار $"], ["SYP", "ليرة"]], "USD");
      const list = h("select", {}, opt(lists.price_lists, "كل النشرات"));
      const prod = h("select", {}, opt(prods.products, "كل المواد"));
      const cat = h("select", {}, opt(cats.categories, "كل التصنيفات"));
      const cu = h("select", {}, opt(cust.customers, "كل العملاء"));
      const from = h("input", { type: "date" });
      const to = h("input", { type: "date" });
      const nz = (v) => v ? Number(v) : void 0;
      main.append(card(
        "خصم جديد",
        h("p", { class: "muted" }, "عند تطابق أكثر من خصم على نفس البند يُطبَّق الأكبر فقط (لا تُجمع الخصومات)."),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              const v = num(value.value);
              if (!Number.isFinite(v) || v <= 0) return flash("قيمة الخصم غير صالحة");
              const body = {
                name: name.value,
                discount_type: type.value,
                value: type.value === "percent" ? Math.round(v * 100) : Math.round(v * 100),
                fixed_currency: type.value === "fixed" ? fcur.value : void 0,
                price_list_id: nz(list.value),
                product_id: nz(prod.value),
                category_id: nz(cat.value),
                customer_id: nz(cu.value),
                valid_from: from.value || void 0,
                valid_to: to.value || void 0
              };
              run(() => api("POST", "/api/discounts", body), { okMessage: "أُضيف الخصم" });
            }
          },
          h(
            "div",
            { class: "grid-form" },
            field("اسم الخصم", name),
            field("النوع", type),
            field("القيمة (٪ أو مبلغ)", value),
            field("عملة المبلغ الثابت", fcur),
            field("النشرة", list),
            field("المادة", prod),
            field("التصنيف", cat),
            field("العميل", cu),
            field("من تاريخ", from),
            field("إلى تاريخ (غير شامل)", to)
          ),
          h("button", { class: "primary", type: "submit" }, "إضافة")
        )
      ));
    }
    main.append(card("الخصومات", table(
      ["الاسم", "القيمة", "الشروط", "الحالة", ""],
      disc.discounts.map((d) => h(
        "tr",
        {},
        h("td", {}, d.name),
        h("td", {}, d.discount_type === "percent" ? `${d.value / 100}%` : money(d.value, d.fixed_currency)),
        h("td", { class: "wrap" }, [d.price_list_name, d.customer_name, d.product_name, d.category_name].filter(Boolean).join(" / ") || "الكل"),
        h("td", {}, d.is_active ? h("span", { class: "badge ok" }, "فعّال") : h("span", { class: "badge off" }, "موقوف")),
        h("td", {}, canDiscount && h("button", { class: "link", onclick: () => run(() => api("PUT", `/api/discounts/${d.id}`, { is_active: !d.is_active })) }, d.is_active ? "إيقاف" : "تفعيل"))
      )),
      { empty: "لا توجد خصومات" }
    )));
  }

  // views/returns.js
  var MANAGERS2 = ["admin", "branch_manager"];
  var STATUS = { pending: "بانتظار الموافقة", approved: "معتمد", rejected: "مرفوض" };
  var COND = { good: "سليمة", damaged: "تالفة" };
  var uuid2 = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  async function viewReturns(main, { me }) {
    const manager = MANAGERS2.includes(me.role);
    const [list, invs, prods] = await Promise.all([
      api("GET", "/api/returns"),
      api("GET", "/api/invoices?status=issued"),
      cachedGet("/api/products")
    ]);
    const pending = list.returns.filter((r) => r.status === "pending");
    if (manager && pending.length) {
      const details = await Promise.all(pending.map((r) => api("GET", `/api/returns/${r.id}`)));
      for (const { return: r } of details) {
        main.append(card(
          `طلب مرتجع #${r.id} — ${r.shop_name} — فاتورة ${r.invoice_no}`,
          h("p", { class: "muted" }, `${r.user_name || ""} — ${fmtTime(r.created_at)} — السبب: ${r.reason}`),
          table(["المادة", "الوحدة", "الكمية", "الحالة", "القيمة"], r.items.map((it) => h(
            "tr",
            {},
            h("td", {}, it.product_name),
            h("td", {}, it.unit_name),
            h("td", {}, fmtQty(it.qty)),
            h("td", {}, COND[it.condition]),
            h("td", {}, money(it.line_total, r.currency))
          ))),
          h("p", {}, h("strong", {}, `المجموع: ${money(r.total, r.currency)} (ينقص من دين العميل)`)),
          h(
            "div",
            { class: "row" },
            h("button", { class: "primary", onclick: () => run(() => api("POST", `/api/returns/${r.id}/approve`), { okMessage: "اعتُمد المرتجع" }) }, "موافقة"),
            h("button", { class: "danger", onclick: () => {
              const reason = prompt("سبب الرفض:");
              if (reason) run(() => api("POST", `/api/returns/${r.id}/reject`, { reason }), { okMessage: "رُفض المرتجع" });
            } }, "رفض")
          )
        ));
      }
    }
    if (["admin", "branch_manager", "rep"].includes(me.role)) {
      const inv = h(
        "select",
        { required: true },
        h("option", { value: "" }, "— اختر الفاتورة —"),
        invs.invoices.map((i) => h("option", { value: i.id }, `${i.invoice_no} — ${i.shop_name} — ${money(i.total, i.currency)}`))
      );
      const reason = h("input", { type: "text", required: true, maxlength: 300, placeholder: "مثلاً: منتهية الصلاحية" });
      const cond = h("select", {}, h("option", { value: "good" }, "سليمة (تعود للمخزون)"), h("option", { value: "damaged" }, "تالفة (لا تعود للمخزون)"));
      const editor = itemsEditor(prods.products);
      main.append(card(
        "مرتجع جديد",
        h("p", { class: "muted" }, manager ? "مرتجع المدير يُعتمد فوراً." : "طلبك يذهب للمدير، وبعد موافقته يعود المخزون وتنقص قيمته من دين العميل."),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              let items;
              try {
                items = editor.getItems();
              } catch (err) {
                return flash(err.message);
              }
              run(
                () => api("POST", "/api/returns", { client_uuid: uuid2(), invoice_id: Number(inv.value), reason: reason.value, condition: cond.value, items }),
                { okMessage: (r) => r.return.status === "approved" ? "اعتُمد المرتجع" : "أُرسل طلب المرتجع للمدير" }
              );
            }
          },
          h("div", { class: "grid-form" }, field("الفاتورة", inv), field("السبب", reason), field("حالة البضاعة", cond)),
          h("h3", {}, "المواد المرتجعة"),
          editor.node,
          h("button", { class: "primary", type: "submit" }, manager ? "تسجيل المرتجع" : "إرسال الطلب")
        )
      ));
    }
    main.append(card(
      "المرتجعات",
      table(
        ["#", "الوقت", "العميل", "الفاتورة", "القيمة", "الحالة"],
        list.returns.map((r) => h(
          "tr",
          {},
          h("td", {}, r.id),
          h("td", {}, fmtTime(r.created_at)),
          h("td", {}, r.shop_name),
          h("td", {}, r.invoice_no),
          h("td", {}, money(r.total, r.currency)),
          h("td", {}, h("span", { class: r.status === "approved" ? "badge ok" : r.status === "rejected" ? "badge off" : "badge" }, STATUS[r.status]))
        )),
        { empty: "لا توجد مرتجعات" }
      )
    ));
  }

  // views/reports.js
  var today = () => (/* @__PURE__ */ new Date()).toLocaleDateString("en-CA");
  var range = { from: `${today().slice(0, 8)}01`, to: today() };
  var METHOD2 = { cash: "نقداً", transfer: "حوالة", cheque: "شيك", journal: "سند قيد (بلا نقد)" };
  async function viewReports(main, { me }) {
    const q = `from=${range.from}&to=${range.to}`;
    const [sales, col, debts] = await Promise.all([
      api("GET", `/api/reports/sales?${q}`),
      api("GET", `/api/reports/collections?${q}`),
      api("GET", "/api/reports/debts")
    ]);
    const from = h("input", { type: "date", value: range.from });
    const to = h("input", { type: "date", value: range.to });
    main.append(card(
      "المدة",
      h(
        "form",
        { class: "row", "data-nodraft": true, onsubmit: (e) => {
          e.preventDefault();
          range.from = from.value;
          range.to = to.value;
          state.refresh();
        } },
        field("من", from),
        field("إلى (شامل)", to),
        h("button", { class: "primary", type: "submit" }, "عرض")
      )
    ));
    main.append(card(
      "ملخص المبيعات",
      table(
        ["العملة", "الفواتير", "الإجمالي", "الخصومات", "المرتجعات", "الصافي"],
        sales.totals.map((t) => h(
          "tr",
          {},
          h("td", {}, t.currency === "USD" ? "دولار" : "ليرة"),
          h("td", {}, t.invoices),
          h("td", {}, money(t.gross, t.currency)),
          h("td", {}, money(t.discounts, t.currency)),
          h("td", {}, money(t.returns, t.currency)),
          h("td", {}, h("strong", {}, money(t.net, t.currency)))
        )),
        { empty: "لا مبيعات بهذه المدة" }
      )
    ));
    main.append(card(
      "المبيعات حسب المندوب",
      table(["المندوب", "العملة", "الفواتير", "الصافي"], sales.by_rep.map((r) => h(
        "tr",
        {},
        h("td", {}, r.full_name || "—"),
        h("td", {}, r.currency),
        h("td", {}, r.invoices),
        h("td", {}, money(r.net, r.currency))
      )), { empty: "لا بيانات" })
    ));
    main.append(card(
      "المبيعات حسب المادة",
      table(["المادة", "الكمية (وحدة أساسية)", "العملة", "الصافي"], sales.by_product.map((r) => h(
        "tr",
        {},
        h("td", {}, r.name),
        h("td", {}, `${fmtQty(r.qty_base)} ${r.base_unit}`),
        h("td", {}, r.currency),
        h("td", {}, money(r.net, r.currency))
      )), { empty: "لا بيانات" })
    ));
    main.append(card(
      "التحصيل",
      table(["العملة", "الطريقة", "عدد الدفعات", "المبلغ"], col.totals.map((t) => h(
        "tr",
        {},
        h("td", {}, t.currency),
        h("td", {}, METHOD2[t.method]),
        h("td", {}, t.payments),
        h("td", {}, money(t.amount, t.currency))
      )), { empty: "لا دفعات" }),
      h("h3", {}, "حسب القابض"),
      table(["القابض", "العملة", "الدفعات", "المبلغ"], col.by_user.map((t) => h(
        "tr",
        {},
        h("td", {}, t.full_name || "—"),
        h("td", {}, t.currency),
        h("td", {}, t.payments),
        h("td", {}, money(t.amount, t.currency))
      )), { empty: "لا بيانات" })
    ));
    main.append(card(
      "ديون العملاء (حتى اليوم)",
      debts.rate ? null : h("p", { class: "flash err" }, "لا يوجد سعر صرف لليوم، فلا يُحسب الصافي بالدولار."),
      table(["العميل", "المندوب", "بالدولار", "بالليرة", "الصافي $", "السقف", "أقدم دين", ""], debts.debts.map((d) => h(
        "tr",
        { class: d.over_limit ? "sel" : "" },
        h("td", {}, d.shop_name),
        h("td", {}, d.rep_name || "—"),
        h("td", {}, money(d.usd, "USD")),
        h("td", {}, money(d.syp, "SYP")),
        h("td", {}, d.net_usd == null ? "—" : money(d.net_usd, "USD")),
        h("td", {}, money(d.credit_limit_usd, "USD")),
        h("td", {}, d.oldest_days == null ? "—" : `${d.oldest_days} يوم`),
        h("td", {}, d.over_limit && h("span", { class: "badge off" }, "فوق السقف"))
      )), { empty: "لا ديون" })
    ));
  }

  // views/audit.js
  var LABELS = {
    login: "تسجيل دخول",
    "password.change": "تغيير كلمة سر (بنفسه)",
    "user.password_reset": "إعادة تعيين كلمة سر",
    "user.revoke_sessions": "إنهاء جلسات",
    "user.create": "إضافة مستخدم",
    "user.update": "تعديل مستخدم",
    "branch.create": "إضافة فرع",
    "branch.update": "تعديل فرع",
    "invoice.issue": "إصدار فاتورة",
    "invoice.cancel": "إلغاء فاتورة",
    "invoice.approve": "موافقة على تجاوز سقف",
    "payment.create": "قبض دفعة",
    "payment.void": "إلغاء دفعة",
    "journal.create": "سند قيد",
    "return.create": "طلب مرتجع",
    "return.approve": "اعتماد مرتجع",
    "return.reject": "رفض مرتجع",
    "stock.receive": "إدخال بضاعة",
    "stock.adjust": "تسوية مخزون",
    "stock.damage": "تالف",
    "rate.set": "سعر صرف",
    "rep_ledger.handover": "تسليم نقد",
    "rep_ledger.shortage": "عجز على مندوب",
    "rep_ledger.waive": "إعفاء من ذمة",
    "backup.download": "تنزيل نسخة احتياطية",
    "customer.create": "إضافة عميل",
    "customer.update": "تعديل عميل",
    "price.set": "تغيير سعر"
  };
  var GROUPS = [
    ["", "الكل"],
    ["user.password_reset", "إعادة كلمات السر"],
    ["user.", "المستخدمون"],
    ["login", "الدخول"],
    ["logout", "الخروج"],
    ["invoice.", "الفواتير"],
    ["payment.", "الدفعات"],
    ["return.", "المرتجعات"],
    ["stock.", "المخزون"],
    ["rep_ledger.", "ذمم المندوبين"]
  ];
  var filter = { action: "", from: "", to: "" };
  async function viewAudit(main) {
    const q = new URLSearchParams({ limit: "300" });
    for (const [k, v] of Object.entries(filter)) if (v) q.set(k, v);
    const { entries } = await api("GET", `/api/audit?${q}`);
    const action = h("select", {}, GROUPS.map(([v, t]) => h("option", { value: v, ...v === filter.action ? { selected: true } : {} }, t)));
    const from = h("input", { type: "date", value: filter.from });
    const to = h("input", { type: "date", value: filter.to });
    main.append(card(
      "سجل العمليات",
      h("p", { class: "muted" }, "كل عملية مهمة بالنظام مسجّلة هنا باسم من نفّذها. كلمات السر لا تُسجَّل أبداً."),
      h(
        "form",
        { class: "row", "data-nodraft": true, onsubmit: (e) => {
          e.preventDefault();
          filter = { action: action.value, from: from.value, to: to.value };
          state.refresh();
        } },
        field("النوع", action),
        field("من", from),
        field("إلى", to),
        h("button", { class: "primary", type: "submit" }, "عرض")
      ),
      table(["الوقت", "المنفّذ", "العملية", "على", "تفاصيل"], entries.map((e) => h(
        "tr",
        {},
        h("td", {}, fmtTime(e.created_at)),
        h("td", {}, e.user_name || "—"),
        h("td", {}, LABELS[e.action] || e.action),
        h("td", {}, e.target_username || (e.entity ? `${e.entity} #${e.entity_id ?? ""}` : "—")),
        h("td", { class: "wrap muted" }, e.details || "")
      ))),
      { empty: "لا عمليات" }
    ));
  }

  // views/backup.js
  var kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  async function download() {
    const res = await fetch("/api/admin/backups/download", { credentials: "same-origin" });
    if (!res.ok) {
      let m = "تعذّر تنزيل النسخة";
      try {
        m = (await res.json()).error || m;
      } catch {
      }
      throw new Error(m);
    }
    const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "crm-backup.db";
    const url = URL.createObjectURL(await res.blob());
    const a = h("a", { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1e4);
    return name;
  }
  async function viewBackup(main) {
    const { backups, newest } = await api("GET", "/api/admin/backups");
    const ageH = newest ? (Date.now() - new Date(newest).getTime()) / 36e5 : null;
    const stale = ageH === null || ageH > 36;
    main.append(card(
      "النسخ الاحتياطي",
      stale && h("p", { class: "flash err" }, ageH === null ? "لا توجد أي نسخة احتياطية بعد." : `آخر نسخة قبل ${Math.round(ageH)} ساعة. تحقق أن النظام يعمل وأن القرص غير ممتلئ.`),
      h("p", { class: "muted" }, "النظام ينسخ تلقائياً كل يوم داخل مجلد data/backups. هذا لا يكفي لوحده: إن تلف الجهاز تضيع النسخ معه. نزّل نسخة دورياً (مثلاً أسبوعياً) واحفظها على فلاشة أو جهاز آخر أو حساب سحابي خاص."),
      h("p", { class: "muted" }, "تحذير: الملف يحوي كل بيانات الشركة وبصمات كلمات السر. لا ترسله ولا ترفعه إلا لمكان آمن وخاص."),
      h("button", { class: "primary", onclick: async (e) => {
        e.target.disabled = true;
        try {
          flash(`نُزّلت النسخة ${await download()}`, "ok");
        } catch (err) {
          flash(err.message);
        } finally {
          e.target.disabled = false;
        }
      } }, "تنزيل نسخة جديدة الآن"),
      h("p", { class: "muted" }, "الاسترجاع: أوقف النظام، ثم انسخ ملف النسخة فوق data/crm.db باسم crm.db، وشغّل النظام.")
    ));
    main.append(card(
      "النسخ المحفوظة على الخادم",
      table(["الملف", "الحجم", "الوقت"], backups.map((b) => h(
        "tr",
        {},
        h("td", {}, b.name),
        h("td", {}, kb(b.size)),
        h("td", {}, fmtTime(b.modified.slice(0, 19).replace("T", " ")))
      )))
    ));
  }

  // charts.js
  var NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs = {}, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== void 0 && v !== null && v !== false) el.setAttribute(k, String(v));
    for (const kid of kids.flat()) if (kid) el.append(kid);
    return el;
  }
  var nf = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
  var usd = (n) => `$${nf(n)}`;
  var shortDate = (d) => d.slice(5).replace("-", "/");
  function lineChart(series, { height = 190, area = true, fmt = usd } = {}) {
    const W = 640;
    const H = height;
    const padL = 8;
    const padR = 8;
    const padT = 14;
    const padB = 24;
    const all = series.flatMap((x) => x.points.map((p) => p.value));
    const max = Math.max(1, ...all);
    const n = Math.max(1, (series[0]?.points.length || 1) - 1);
    const X = (i) => padL + i * (W - padL - padR) / n;
    const Y = (v) => padT + (1 - v / max) * (H - padT - padB);
    const g = s("g");
    for (let k = 0; k <= 3; k++) {
      const y = padT + k * (H - padT - padB) / 3;
      g.append(s("line", { x1: padL, x2: W - padR, y1: y, y2: y, class: "chart-grid" }));
      g.append(s("text", { x: W - padR, y: y - 3, class: "chart-axis", "text-anchor": "end" }, fmt(max * (1 - k / 3))));
    }
    series.forEach((ser, si) => {
      const pts = ser.points.map((p, i) => [X(i), Y(p.value)]);
      const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
      if (area && si === 0 && pts.length) g.append(s("path", { d: `${d} L${pts.at(-1)[0].toFixed(1)},${H - padB} L${pts[0][0].toFixed(1)},${H - padB} Z`, class: `chart-area ${ser.cls}` }));
      g.append(s("path", { d, class: `chart-line ${ser.cls}`, pathLength: 1 }));
      ser.points.forEach((p, i) => g.append(s("circle", { cx: X(i).toFixed(1), cy: Y(p.value).toFixed(1), r: 3, class: `chart-dot ${ser.cls}` }, s("title", {}, `${ser.name} ${shortDate(p.date)}: ${fmt(p.value)}`))));
    });
    const first = series[0]?.points[0]?.date;
    const last = series[0]?.points.at(-1)?.date;
    if (first) g.append(s("text", { x: padL, y: H - 6, class: "chart-axis" }, shortDate(first)));
    if (last) g.append(s("text", { x: W - padR, y: H - 6, class: "chart-axis", "text-anchor": "end" }, shortDate(last)));
    return h(
      "div",
      { class: "chart-wrap" },
      s("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg", role: "img" }, g),
      series.length > 1 && h("div", { class: "chart-legend" }, series.map((x) => h("span", { class: `lg ${x.cls}` }, x.name)))
    );
  }
  function barChart(points, { height = 170, cls = "c-brand", fmt = usd } = {}) {
    const W = 640;
    const H = height;
    const pad = 24;
    const max = Math.max(1, ...points.map((p) => p.value));
    const bw = (W - 16) / points.length;
    const g = s("g");
    points.forEach((p, i) => {
      const bh = p.value / max * (H - pad - 22);
      g.append(s("rect", { x: 8 + i * bw + bw * 0.18, y: H - pad - bh, width: bw * 0.64, height: Math.max(bh, 1), rx: 5, class: `chart-bar ${cls}`, "data-i": i }, s("title", {}, `${shortDate(p.date)}: ${fmt(p.value)}`)));
      g.append(s("text", { x: 8 + i * bw + bw / 2, y: H - 7, class: "chart-axis", "text-anchor": "middle" }, shortDate(p.date)));
      g.append(s("text", { x: 8 + i * bw + bw / 2, y: H - pad - bh - 5, class: "chart-axis", "text-anchor": "middle" }, fmt(p.value)));
    });
    return h("div", { class: "chart-wrap" }, s("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg", role: "img" }, g));
  }
  function hbars(items, { fmt = usd, cls = "c-brand" } = {}) {
    const max = Math.max(1, ...items.map((i) => i.value));
    if (!items.length) return h("p", { class: "muted" }, "لا توجد بيانات بعد");
    return h("div", { class: "hbars" }, items.map((it, i) => {
      const bar = h("i", { class: `hb-fill ${cls}` });
      bar.style.setProperty("--w", `${Math.max(3, it.value / max * 100)}%`);
      bar.style.setProperty("--i", String(i));
      return h("div", { class: "hb-row" }, h("span", { class: "hb-name" }, it.name), h("div", { class: "hb-track" }, bar), h("b", { class: "hb-val" }, fmt(it.value)));
    }));
  }
  function donut(items, { fmt = usd } = {}) {
    const total = items.reduce((n, i) => n + i.value, 0);
    const R = 52;
    const C = 2 * Math.PI * R;
    const g = s("g", { transform: "rotate(-90 70 70)" });
    g.append(s("circle", { cx: 70, cy: 70, r: R, class: "donut-bg" }));
    let acc = 0;
    items.forEach((it, i) => {
      if (!total || !it.value) return;
      const len = it.value / total * C;
      g.append(s("circle", { cx: 70, cy: 70, r: R, class: `donut-seg seg${i}`, "stroke-dasharray": `${len.toFixed(2)} ${(C - len).toFixed(2)}`, "stroke-dashoffset": (-acc).toFixed(2) }, s("title", {}, `${it.name}: ${fmt(it.value)}`)));
      acc += len;
    });
    return h(
      "div",
      { class: "donut-box" },
      s("svg", { viewBox: "0 0 140 140", class: "donut-svg", role: "img" }, g, s("text", { x: 70, y: 66, class: "donut-total", "text-anchor": "middle" }, usd(total)), s("text", { x: 70, y: 84, class: "chart-axis", "text-anchor": "middle" }, "إجمالي الذمم")),
      h("ul", { class: "donut-legend" }, items.map((it, i) => h("li", {}, h("i", { class: `dot seg${i}` }), ` ${it.name} يوماً: `, h("b", {}, fmt(it.value)))))
    );
  }

  // views/purchases.js
  var MANAGERS3 = ["admin", "branch_manager"];
  var METHOD3 = { cash: "نقداً", transfer: "حوالة", cheque: "شيك" };
  var uuid3 = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  var select2 = (options, value) => h("select", {}, options.map(([v, label]) => h("option", { value: v, selected: String(v) === String(value) }, label)));
  var sub = "invoices";
  var openPurchase = null;
  var openSupplier = null;
  var goPurchases = (s2) => {
    sub = s2;
    openPurchase = null;
    openSupplier = null;
    state.refresh();
  };
  async function viewPurchases(main, { me }) {
    main.append(h("div", { class: "seg-tabs" }, [["invoices", "فواتير الشراء"], ["suppliers", "الموردون"], ["report", "تقرير المشتريات"]].map(([k, label]) => h("button", { class: k === sub ? "seg-tab active" : "seg-tab", onclick: () => goPurchases(k) }, label))));
    if (sub === "suppliers") return suppliersView(main, me);
    if (sub === "report") return reportView(main);
    return invoicesView(main, me);
  }
  async function invoicesView(main, me) {
    const [{ suppliers }, { products }, { purchases }, { costs }] = await Promise.all([
      api("GET", "/api/suppliers?active=1"),
      api("GET", "/api/products"),
      api("GET", "/api/purchases"),
      api("GET", "/api/purchases/last-costs/list")
    ]);
    const activeProducts = products.filter((p) => p.is_active);
    if (!suppliers.length) {
      main.append(card("فاتورة شراء جديدة", h("p", { class: "muted" }, "أضف مورداً أولاً من تبويب «الموردون»."), h("button", { class: "primary", onclick: () => goPurchases("suppliers") }, "الذهاب للموردين")));
    } else {
      const supplier = select2(suppliers.map((s2) => [s2.id, s2.name]), suppliers[0].id);
      const currency = select2([["USD", "دولار $"], ["SYP", "ليرة سورية"]], "USD");
      const supNo = h("input", { type: "text", maxlength: 60, placeholder: "اختياري" });
      const paid = h("input", { type: "text", inputmode: "decimal", placeholder: "اتركه فارغاً = آجل بالكامل" });
      const method = select2(Object.entries(METHOD3), "cash");
      const notes = h("input", { type: "text", maxlength: 500, placeholder: "اختياري" });
      const rowsBox = h("div", { class: "items" });
      const rows = [];
      const totalEl = h("b", {}, "0");
      let invUuid = uuid3();
      const costHint = (productId, unitId) => {
        const c = costs.find((x) => x.product_id === Number(productId) && x.unit_id === Number(unitId) && x.currency === currency.value);
        return c ? `آخر شراء: ${money(c.unit_cost, c.currency)}` : "";
      };
      const recalc = () => {
        let sum = 0;
        for (const r of rows) {
          const q = num(r.qty.value);
          const c = toMinor(r.cost.value);
          const line = Number.isFinite(q) && Number.isFinite(c) ? Math.round(q * c) : 0;
          r.line.textContent = line ? money(line, currency.value) : "—";
          sum += line;
          r.hint.textContent = costHint(r.product.value, r.unit.value);
        }
        totalEl.textContent = money(sum, currency.value);
      };
      const addRow = () => {
        const product = h("select", {}, h("option", { value: "" }, "— المادة —"), activeProducts.map((p) => h("option", { value: p.id }, p.name)));
        const unit = h("select", {});
        const qty = h("input", { type: "text", inputmode: "decimal", placeholder: "الكمية" });
        const cost = h("input", { type: "text", inputmode: "decimal", placeholder: "سعر الوحدة" });
        const line = h("span", { class: "muted" }, "—");
        const hint = h("small", { class: "muted" });
        const fillUnits = () => {
          const p = activeProducts.find((x) => String(x.id) === product.value);
          unit.replaceChildren(...p ? p.units.map((u) => h("option", { value: u.id }, unitLabel(u, p.base_unit))) : []);
          recalc();
        };
        product.addEventListener("change", fillUnits);
        for (const el of [unit, qty, cost]) el.addEventListener("input", recalc);
        const row = { product, unit, qty, cost, line, hint };
        rows.push(row);
        rowsBox.append(h(
          "div",
          { class: "item-row" },
          product,
          unit,
          qty,
          cost,
          line,
          hint,
          h("button", { class: "link", type: "button", onclick: (e) => {
            rows.splice(rows.indexOf(row), 1);
            e.target.closest(".item-row").remove();
            recalc();
          } }, "حذف")
        ));
      };
      currency.addEventListener("change", recalc);
      addRow();
      main.append(card(
        "فاتورة شراء جديدة",
        h("p", { class: "muted" }, "تُدخل البضاعة لمستودع فرع المورد فوراً وتُسجَّل تكلفتها، وما لم يُدفع منها يصير ديناً للمورد."),
        h(
          "form",
          {
            onsubmit: (e) => {
              e.preventDefault();
              const items = rows.map((r, i) => {
                if (!r.product.value) throw new Error(`اختر المادة بالسطر ${i + 1}`);
                const q = num(r.qty.value);
                const c = toMinor(r.cost.value);
                if (!Number.isFinite(q) || q <= 0) throw new Error(`كمية غير صالحة بالسطر ${i + 1}`);
                if (!Number.isFinite(c) || c < 0) throw new Error(`سعر غير صالح بالسطر ${i + 1}`);
                return { product_id: Number(r.product.value), unit_id: Number(r.unit.value), qty: q, unit_cost: c };
              });
              if (!items.length) throw new Error("أضف مادة واحدة على الأقل");
              const total = items.reduce((n, it) => n + Math.round(it.qty * it.unit_cost), 0);
              const paidMinor = paid.value.trim() ? toMinor(paid.value) : 0;
              if (!Number.isFinite(paidMinor) || paidMinor < 0 || paidMinor > total) throw new Error("المبلغ المدفوع غير صالح أو أكبر من المجموع");
              const name = supplier.selectedOptions[0].textContent;
              if (!confirm(`تأكيد فاتورة شراء من «${name}»؟
المجموع: ${money(total, currency.value)}
المدفوع الآن: ${money(paidMinor, currency.value)}
يبقى للمورد: ${money(total - paidMinor, currency.value)}
(تُدخل البضاعة للمخزون فوراً)`)) return;
              const body = { client_uuid: invUuid, syp_scale: "new", supplier_id: Number(supplier.value), currency: currency.value, supplier_invoice_no: supNo.value || void 0, items, paid_amount: paidMinor || void 0, payment_method: method.value, notes: notes.value || void 0 };
              run(
                async () => {
                  const r = await api("POST", "/api/purchases", body);
                  invUuid = uuid3();
                  openPurchase = r.purchase.id;
                  return r;
                },
                { okMessage: (r) => `تم تسجيل فاتورة الشراء ${r.purchase.purchase_no} وأُدخلت البضاعة للمخزون` }
              );
            }
          },
          h("div", { class: "grid-form" }, field("المورد", supplier), field("العملة", currency), field("رقم فاتورة المورد", supNo)),
          h("h3", {}, "المواد"),
          rowsBox,
          h("button", { class: "secondary", type: "button", onclick: addRow }, "+ إضافة مادة"),
          h("p", {}, "المجموع: ", totalEl),
          h("div", { class: "grid-form" }, field("المدفوع الآن", paid), field("طريقة الدفع", method), field("ملاحظات", notes)),
          h("button", { class: "primary", type: "submit" }, "تسجيل فاتورة الشراء")
        )
      ));
    }
    if (openPurchase) {
      const p = (await api("GET", `/api/purchases/${openPurchase}`)).purchase;
      main.append(card(
        `فاتورة الشراء ${p.purchase_no}`,
        h("p", {}, `المورد: ${p.supplier_name} — ${fmtTime(p.created_at)} — ${p.status === "issued" ? "صادرة" : "ملغاة"}${p.supplier_invoice_no ? ` — رقم المورد: ${p.supplier_invoice_no}` : ""}`),
        table(["المادة", "الوحدة", "الكمية", "سعر الوحدة", "المجموع"], p.items.map((it) => h(
          "tr",
          {},
          h("td", {}, it.product_name),
          h("td", {}, it.unit_name),
          h("td", {}, fmtQty(it.qty)),
          h("td", {}, money(it.unit_cost, p.currency)),
          h("td", {}, money(it.line_total, p.currency))
        ))),
        h("p", {}, `المجموع ${money(p.total, p.currency)} — دُفع عند الشراء ${money(p.paid_now, p.currency)}`),
        p.notes && h("p", { class: "muted" }, p.notes),
        p.status === "cancelled" && h("p", { class: "flash err" }, `ملغاة: ${p.cancel_reason}`),
        h(
          "div",
          { class: "row" },
          p.status === "issued" && MANAGERS3.includes(me.role) && h("button", { class: "danger", onclick: () => {
            const reason = prompt("سبب إلغاء فاتورة الشراء (يُخرج البضاعة من المخزون):");
            if (reason) run(() => api("POST", `/api/purchases/${p.id}/cancel`, { reason }), { okMessage: "أُلغيت فاتورة الشراء وأُخرجت البضاعة" });
          } }, "إلغاء الفاتورة"),
          h("button", { class: "secondary", onclick: () => {
            openPurchase = null;
            state.refresh();
          } }, "إغلاق")
        )
      ));
    }
    main.append(card("فواتير الشراء", table(["الرقم", "المورد", "الوقت", "المجموع", "المدفوع عند الشراء", "الحالة", ""], purchases.map((p) => h(
      "tr",
      {},
      h("td", {}, p.purchase_no),
      h("td", {}, p.supplier_name),
      h("td", {}, fmtTime(p.created_at)),
      h("td", {}, money(p.total, p.currency)),
      h("td", {}, money(p.paid_now, p.currency)),
      h("td", {}, p.status === "issued" ? "صادرة" : "ملغاة"),
      h("td", {}, h("button", { class: "link", onclick: () => {
        openPurchase = p.id;
        state.refresh();
      } }, "عرض"))
    )), { empty: "لا توجد فواتير شراء بعد" })));
  }
  async function suppliersView(main, me) {
    const { suppliers } = await api("GET", "/api/suppliers");
    const bal = (b) => ["USD", "SYP"].filter((c) => b[c]).map((c) => h("div", { class: b[c] > 0 ? "neg" : "pos" }, `${b[c] > 0 ? "علينا" : "لنا"} ${money(Math.abs(b[c]), c)}`));
    main.append(card("الموردون", table(
      ["المورد", ...me.role === "admin" ? ["الفرع"] : [], "الهاتف", "الرصيد", "الحالة", ""],
      suppliers.map((s2) => h(
        "tr",
        {},
        h("td", {}, s2.name),
        me.role === "admin" && h("td", {}, s2.branch_name),
        h("td", {}, s2.phone || "—"),
        h("td", {}, bal(s2.balance).length ? bal(s2.balance) : "—"),
        h("td", {}, statusBadge(s2.is_active)),
        h(
          "td",
          {},
          h("button", { class: "link", onclick: () => {
            openSupplier = s2.id;
            state.refresh();
          } }, "كشف حساب"),
          " ",
          h("button", { class: "link", onclick: () => run(() => api("PATCH", `/api/suppliers/${s2.id}`, { is_active: !s2.is_active })) }, s2.is_active ? "تعطيل" : "تفعيل")
        )
      )),
      { empty: "لا يوجد موردون بعد" }
    )));
    if (openSupplier) await supplierStatement(main, me, openSupplier);
    const name = h("input", { required: true, maxlength: 120 });
    const phone = h("input", { maxlength: 40 });
    const notes = h("input", { maxlength: 300 });
    let branchSel = null;
    if (me.role === "admin") {
      const { branches } = await api("GET", "/api/branches");
      branchSel = select2(branches.map((b) => [b.id, b.name]), branches[0]?.id);
    }
    main.append(card("إضافة مورد", h("form", {
      class: "grid-form",
      onsubmit: (e) => {
        e.preventDefault();
        run(() => api("POST", "/api/suppliers", { name: name.value, phone: phone.value || void 0, notes: notes.value || void 0, ...branchSel ? { branch_id: Number(branchSel.value) } : {} }), { okMessage: "أُضيف المورد" });
      }
    }, field("اسم المورد", name), branchSel && field("الفرع", branchSel), field("الهاتف", phone), field("ملاحظات", notes), h("button", { class: "primary", type: "submit" }, "إضافة"))));
  }
  async function supplierStatement(main, me, supplierId) {
    const st = await api("GET", `/api/suppliers/${supplierId}/statement`);
    const currency = select2([["USD", "دولار $"], ["SYP", "ليرة سورية"]], "USD");
    const amount = h("input", { type: "text", inputmode: "decimal", required: true, placeholder: "المبلغ" });
    const method = select2(Object.entries(METHOD3), "cash");
    const note = h("input", { type: "text", maxlength: 300, placeholder: "اختياري" });
    let payUuid = uuid3();
    const bal = ["USD", "SYP"].map((c) => `${c === "USD" ? "دولار" : "ليرة"}: ${st.balance[c] > 0 ? "علينا" : st.balance[c] < 0 ? "لنا" : "مسدّد"} ${st.balance[c] ? money(Math.abs(st.balance[c]), c) : ""}`);
    main.append(card(
      `كشف حساب: ${st.supplier.name}`,
      h("p", {}, bal.join(" — ")),
      h("h3", {}, "فواتير الشراء"),
      table(["الرقم", "رقم المورد", "الوقت", "المجموع", "الحالة"], st.purchases.map((p) => h("tr", {}, h("td", {}, p.purchase_no), h("td", {}, p.supplier_invoice_no || "—"), h("td", {}, fmtTime(p.created_at)), h("td", {}, money(p.total, p.currency)), h("td", {}, p.status === "issued" ? "صادرة" : "ملغاة"))), { empty: "لا توجد فواتير" }),
      h("h3", {}, "الدفعات للمورد"),
      table(["الوقت", "المبلغ", "الطريقة", "ملاحظة", "الحالة", ""], st.payments.map((p) => h(
        "tr",
        {},
        h("td", {}, fmtTime(p.created_at)),
        h("td", {}, money(p.amount, p.currency)),
        h("td", {}, METHOD3[p.method]),
        h("td", {}, p.note || ""),
        h("td", {}, p.voided_at ? "ملغاة" : "نافذة"),
        h("td", {}, !p.voided_at && ["admin", "branch_manager"].includes(me.role) && h("button", { class: "link", onclick: () => {
          const reason = prompt("سبب إلغاء الدفعة:");
          if (reason) run(() => api("POST", `/api/supplier-payments/${p.id}/void`, { reason }), { okMessage: "أُلغيت الدفعة" });
        } }, "إلغاء"))
      )), { empty: "لا توجد دفعات" }),
      h("h3", {}, "دفعة جديدة للمورد"),
      h("form", {
        class: "grid-form",
        onsubmit: (e) => {
          e.preventDefault();
          const a = toMinor(amount.value);
          if (!Number.isFinite(a) || a <= 0) return flash("المبلغ غير صالح");
          if (!confirm(`تأكيد دفع ${money(a, currency.value)} للمورد «${st.supplier.name}»؟
انتبه للأصفار الزائدة.`)) return;
          const body = { client_uuid: payUuid, syp_scale: "new", supplier_id: supplierId, currency: currency.value, amount: a, method: method.value, note: note.value || void 0 };
          run(async () => {
            const r = await api("POST", "/api/supplier-payments", body);
            payUuid = uuid3();
            return r;
          }, { okMessage: "سُجّلت الدفعة" });
        }
      }, field("العملة", currency), field("المبلغ", amount), field("الطريقة", method), field("ملاحظة", note), h("button", { class: "primary", type: "submit" }, "تسجيل الدفعة")),
      h("div", { class: "row" }, h("button", { class: "secondary", onclick: () => {
        openSupplier = null;
        state.refresh();
      } }, "إغلاق الكشف"))
    ));
  }
  var repFrom = null;
  var repTo = null;
  async function reportView(main) {
    const today2 = (/* @__PURE__ */ new Date()).toLocaleDateString("en-CA");
    repFrom ?? (repFrom = `${today2.slice(0, 8)}01`);
    repTo ?? (repTo = today2);
    const from = h("input", { type: "date", value: repFrom });
    const to = h("input", { type: "date", value: repTo });
    main.append(card("تقرير المشتريات", h(
      "form",
      { class: "grid-form", "data-nodraft": true, onsubmit: (e) => {
        e.preventDefault();
        repFrom = from.value;
        repTo = to.value;
        state.refresh();
      } },
      field("من", from),
      field("إلى", to),
      h("button", { class: "primary", type: "submit" }, "عرض")
    )));
    const r = await api("GET", `/api/reports/purchases?from=${repFrom}&to=${repTo}`);
    main.append(card("الإجمالي", table(["العملة", "عدد الفواتير", "المجموع"], r.totals.map((t) => h("tr", {}, h("td", {}, t.currency), h("td", {}, fmtQty(t.purchases)), h("td", {}, money(t.total, t.currency)))), { empty: "لا مشتريات بهذه المدة" })));
    main.append(card("حسب المورد", table(["المورد", "العملة", "الفواتير", "المجموع"], r.by_supplier.map((x) => h("tr", {}, h("td", {}, x.name), h("td", {}, x.currency), h("td", {}, fmtQty(x.purchases)), h("td", {}, money(x.total, x.currency)))), { empty: "لا بيانات" })));
    main.append(card(
      "حسب المادة",
      hbars(r.by_product.map((x) => ({ name: `${x.name} (${x.currency})`, value: x.total / 100 })), { fmt: (n) => fmtQty(n) }),
      table(["المادة", "العملة", "الكمية (وحدة أساسية)", "المجموع"], r.by_product.map((x) => h("tr", {}, h("td", {}, x.name), h("td", {}, x.currency), h("td", {}, `${fmtQty(x.qty_base)} ${x.base_unit}`), h("td", {}, money(x.total, x.currency)))), { empty: "لا بيانات" })
    ));
  }

  // views/dashboard.js
  var DASH_SECTIONS = [["happened", "ما حدث"], ["now", "ما يحدث الآن"], ["will", "ما سيحدث"]];
  var kpi = (label, value, cls = "") => h("div", { class: `kpi ${cls}` }, h("span", { class: "kpi-l" }, label), h("b", { class: "kpi-v" }, value));
  async function viewDashboard(main, ctx = {}) {
    const section = ctx.section || "happened";
    const d = await api("GET", "/api/dashboard");
    main.append(h("div", { class: "seg-tabs" }, DASH_SECTIONS.map(([k, label]) => h("button", { class: k === section ? "seg-tab active" : "seg-tab", onclick: () => ctx.goSection?.(k) }, label))));
    if (!d.rate) main.append(h("p", { class: "flash warn" }, "لا يوجد سعر صرف معتمد لليوم، فالأرقام بالليرة قد لا تكون دقيقة بالدولار."));
    main.append(h("p", { class: "muted" }, `كل المبالغ بالدولار تقريباً (الليرة ÷ سعر الصرف المسجّل وقت العملية). تاريخ اليوم: ${d.today}`));
    if (section === "happened") {
      const t = d.happened.totals;
      main.append(h(
        "div",
        { class: "kpis" },
        kpi("مبيعات آخر 30 يوماً", usd(t.sales), "k-brand"),
        kpi("المقبوض (غير سندات القيد)", usd(t.collections), "k-teal"),
        kpi("المشتريات", usd(t.purchases), "k-amber"),
        kpi("عدد الفواتير", fmtQty(t.invoices))
      ));
      main.append(card(
        "المبيعات والتحصيل والمشتريات يومياً",
        lineChart([
          { name: "المبيعات", cls: "c-brand", points: d.happened.sales },
          { name: "المقبوض", cls: "c-teal", points: d.happened.collections },
          { name: "المشتريات", cls: "c-amber", points: d.happened.purchases }
        ])
      ));
      main.append(h(
        "div",
        { class: "two-col" },
        card("أفضل العملاء (30 يوماً)", hbars(d.happened.top_customers)),
        card("أكثر المواد مبيعاً (بالوحدة الأساسية)", hbars(d.happened.top_products, { fmt: (n) => fmtQty(n), cls: "c-teal" }))
      ));
      main.append(card("عدد الفواتير يومياً", barChart(d.happened.invoices.slice(-14), { cls: "c-teal", fmt: (n) => fmtQty(n) })));
    }
    if (section === "now") {
      const n = d.now;
      main.append(h(
        "div",
        { class: "kpis" },
        kpi("فواتير اليوم", fmtQty(n.invoices_today), "k-brand"),
        kpi("ذمم العملاء (لنا)", usd(n.receivable), "k-teal"),
        kpi("ديون الموردين (علينا)", usd(n.payable), "k-amber"),
        kpi("نقد بذمة المندوبين", usd(n.rep_cash)),
        kpi("جلسات تحميل مفتوحة", fmtQty(n.open_sessions)),
        kpi("فواتير تحتاج مراجعة", fmtQty(n.needs_review), n.needs_review ? "k-red" : "")
      ));
      main.append(h(
        "div",
        { class: "two-col" },
        card("أعمار ديون العملاء", donut(n.aging)),
        card("الصافي التقريبي", h(
          "div",
          { class: "net" },
          h("p", {}, "لنا عند العملاء: ", h("b", { class: "pos" }, usd(n.receivable))),
          h("p", {}, "علينا للموردين: ", h("b", { class: "neg" }, usd(n.payable))),
          h("p", { class: "net-total" }, "الفرق: ", h("b", { class: n.receivable - n.payable >= 0 ? "pos" : "neg" }, usd(n.receivable - n.payable))),
          h("p", { class: "muted" }, "لا يشمل النقد بالصندوق ولا قيمة المخزون.")
        ))
      ));
    }
    if (section === "will") {
      const w = d.will;
      main.append(h("div", { class: "kpis" }, kpi("مبيعات متوقعة (7 أيام)", usd(w.forecast_total), "k-brand"), kpi("مواد قد تنفد خلال 14 يوماً", fmtQty(w.running_out.length), w.running_out.length ? "k-red" : "")));
      main.append(card(
        "توقع المبيعات للأيام السبعة القادمة",
        barChart(w.sales_forecast, { cls: "c-brand" }),
        h("p", { class: "muted" }, "تقدير بسيط: متوسط نفس اليوم من الأسبوع خلال آخر 4 أسابيع. ليس وعداً، ويتأثر بالأعياد وتغيّر الأسعار.")
      ));
      main.append(card(
        "مواد ستنفد قريباً (حسب معدل البيع الحالي)",
        table(
          ["المادة", "المتوفر بمستودع الفرع", "تكفي لحوالي"],
          w.running_out.map((r) => h(
            "tr",
            {},
            h("td", {}, r.name),
            h("td", {}, `${fmtQty(r.qty)} ${r.unit}`),
            h("td", { class: r.days <= 3 ? "neg" : "" }, `${fmtQty(r.days)} يوم`)
          )),
          { empty: "لا توجد مواد مهددة بالنفاد خلال 14 يوماً. ممتاز." }
        ),
        h("p", { class: "muted" }, w.expected_collection_note)
      ));
    }
  }

  // nav.js
  var NS2 = "http://www.w3.org/2000/svg";
  var ICONS = {
    home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
    branch: "M4 21V7l8-4 8 4v14M9 21v-5h6v5M9 10h.01M15 10h.01M9 13h.01M15 13h.01",
    users: "M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7M21 20v-2a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8",
    box: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8",
    tag: "M20 13l-7 7-9-9V4h7l9 9zM8.5 8.5h.01",
    doc: "M7 3h8l5 5v13H7zM14 3v6h6M10 13h7M10 17h7",
    ret: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-2",
    wallet: "M3 7h16a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 7l12-3v3M16 14h.01",
    cart: "M3 4h2l2.4 11h10l2-8H7M9 20h.01M17 20h.01",
    chart: "M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-9",
    rate: "M7 7h11l-3-3M17 17H6l3 3M4 12h16",
    truck: "M2 6h11v10H2zM13 9h5l3 3v4h-8M6 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3M17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3",
    scale: "M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 006 0L5 7zM19 7l-3 7a3.5 3.5 0 006 0l-3-7z",
    log: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
    shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
    user: "M12 12a4 4 0 100-8 4 4 0 000 8M4 21a8 8 0 0116 0",
    key: "M14 10a4 4 0 11-3.5 6L3 16v3h3v-2h2v-2h2.5M16 8h.01",
    dash: "M4 13h6V4H4zM14 20h6V11h-6zM14 8h6V4h-6zM4 20h6v-4H4z",
    clock: "M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18",
    spark: "M4 17l5-6 4 3 7-9M16 5h4v4",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6",
    out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
    down: "M12 4v11M7 10l5 5 5-5M5 20h14"
  };
  function icon(name, cls = "ic") {
    const svg = document.createElementNS(NS2, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS2, "path");
    path.setAttribute("d", ICONS[name] || ICONS.dot || ICONS.home);
    svg.append(path);
    return svg;
  }
  var HOME_GROUPS = [
    ["المبيعات", [["invoices", "doc"], ["returns", "ret"], ["accounts", "wallet"], ["ledger", "scale"]]],
    ["المشتريات", [["purchases", "cart"]]],
    ["المخزون", [["stock", "box"], ["loading", "truck"], ["variances", "scale"]]],
    ["البيانات", [["customers", "users"], ["products", "box"], ["prices", "tag"], ["org", "branch"], ["branches", "branch"], ["users", "user"]]],
    ["المالية", [["reports", "chart"], ["rates", "rate"]]],
    ["الإدارة", [["audit", "log"]]]
  ];
  var openKey = null;
  var closers = [];
  function closeAll() {
    for (const c of closers) c();
    openKey = null;
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.(".dd")) closeAll();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });
  function alignPanel(btn, panel) {
    const vw = document.documentElement?.clientWidth || globalThis.innerWidth || 0;
    const r = btn.getBoundingClientRect();
    if (!vw || !r.width) return;
    panel.classList.toggle("end", r.left + r.width / 2 < vw / 2);
  }
  function clampPanel(panel, margin = 8) {
    const r = panel.getBoundingClientRect();
    const vw = document.documentElement?.clientWidth || globalThis.innerWidth || 0;
    if (!vw || !r.width) return;
    let dx = 0;
    if (r.left < margin) dx = margin - r.left;
    else if (r.right > vw - margin) dx = vw - margin - r.right;
    panel.style.setProperty("translate", dx ? `${Math.round(dx)}px 0` : "none");
  }
  function dropdown({ key, label, ic, build, wide = false, current = false }) {
    const panel = h("div", { class: wide ? "dd-panel wide" : "dd-panel", role: "menu" });
    const btn = h("button", { class: current ? "dd-btn current" : "dd-btn", "aria-haspopup": "true", "aria-expanded": "false", type: "button" }, icon(ic), h("span", {}, label), icon("down", "ic chev"));
    const root = h("div", { class: "dd" }, btn, panel);
    const close = () => {
      root.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
    };
    closers.push(close);
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const was = root.classList.contains("open");
      closeAll();
      if (was) return;
      openKey = key;
      panel.replaceChildren();
      root.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      alignPanel(btn, panel);
      await build(panel, close);
      clampPanel(panel);
      globalThis.requestAnimationFrame?.(() => clampPanel(panel));
    });
    return root;
  }
  function menuItem({ label, ic, active = false, onclick, note }, i = 0) {
    const b = h("button", { class: active ? "dd-item active" : "dd-item", role: "menuitem", type: "button", onclick }, h("span", { class: "bub" }, icon(ic)), h("span", { class: "lbl" }, label), note && h("small", {}, note));
    b.style.setProperty("--i", String(i));
    return b;
  }
  var initial = (name) => (name || "?").trim().charAt(0);
  function userDock(me, onLogout) {
    return h(
      "div",
      { class: "user-dock no-print" },
      h("span", { class: "avatar" }, initial(me.full_name)),
      h("div", { class: "ud-text" }, h("b", {}, me.full_name), h("small", {}, [ROLE_LABELS[me.role], me.branch_name ? ` — ${me.branch_name}` : ""])),
      h("button", { class: "ud-out", type: "button", onclick: onLogout }, icon("out"), h("span", {}, "خروج"))
    );
  }
  var fmtBytes = (n) => n == null ? "—" : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

  // views/org.js
  var MANAGERS4 = ["admin", "branch_manager"];
  var opened = /* @__PURE__ */ new Set();
  var stat = (n, label) => h("div", { class: "stat" }, h("div", { class: "stat-n" }, String(n)), h("div", { class: "muted" }, label));
  async function viewOrg(main, { me }) {
    const tree = await api("GET", "/api/org/tree");
    const manager = MANAGERS4.includes(me.role);
    if (me.role === "admin") {
      const al = await api("GET", "/api/admin/alerts").catch(() => null);
      if (al?.resets.length) {
        main.append(h(
          "div",
          { class: "flash warn" },
          h("strong", {}, "إعادة تعيين كلمات سر (آخر 7 أيام):"),
          h("ul", {}, al.resets.map((r) => h("li", {}, `${fmtTime(r.created_at)} — ${r.by_name || "?"} أعاد تعيين كلمة سر ${r.target_name || r.target_username || ""}`)))
        ));
      }
      if (al?.rejected_rates) main.append(h("div", { class: "flash warn" }, `رُفض ${al.rejected_rates} سعر صرف تلقائي هذا الأسبوع (خارج المجال أو قفزة كبيرة). راجع سجل العمليات.`));
    }
    main.append(card(
      "هيكل الشركة",
      h("div", { class: "stats" }, stat(tree.totals.customers, "عميل"), stat(tree.totals.reps, "مندوب"), stat(tree.totals.branches, "فرع")),
      h("p", { class: "muted" }, "اضغط على الفرع ثم المندوب لترى عملاءه." + (manager ? " وتقدر تنقل عملاء من مندوب لآخر." : ""))
    ));
    const node = (key, summaryText, load, extraClass = "") => {
      const body = h("div", { class: "tree-body" });
      const d = h("details", { class: `tree-node ${extraClass}` }, h("summary", {}, summaryText), body);
      let loaded = false;
      const fill = async () => {
        if (loaded) return;
        loaded = true;
        try {
          await load(body);
        } catch (err) {
          body.append(h("p", { class: "flash err" }, err.message));
          loaded = false;
        }
      };
      d.addEventListener("toggle", () => {
        if (d.open) {
          opened.add(key);
          fill();
        } else opened.delete(key);
      });
      if (opened.has(key)) {
        d.open = true;
        fill();
      }
      return d;
    };
    const customersTable = (list, { repsInBranch, fromRepId, branchId }) => {
      const checks = /* @__PURE__ */ new Map();
      const rows = list.map((c) => {
        const cb = manager ? h("input", { type: "checkbox" }) : null;
        if (cb) checks.set(c.id, cb);
        return h(
          "tr",
          {},
          manager && h("td", {}, cb),
          h("td", {}, c.shop_name),
          h("td", {}, c.owner_name || "—"),
          h("td", {}, c.phone || "—"),
          h("td", {}, c.is_active ? h("span", { class: "badge ok" }, "فعّال") : h("span", { class: "badge off" }, "معطّل"))
        );
      });
      const wrap = h("div", {});
      wrap.append(h("table", {}, h("thead", {}, h("tr", {}, manager && h("th", {}, ""), h("th", {}, "المحل"), h("th", {}, "صاحب المحل"), h("th", {}, "الهاتف"), h("th", {}, "الحالة"))), h("tbody", {}, rows)));
      if (!list.length) wrap.append(h("p", { class: "muted" }, "لا يوجد عملاء"));
      if (manager && list.length) {
        const targets = repsInBranch.filter((r) => r.is_active && r.id !== fromRepId);
        if (targets.length) {
          const sel = h("select", {}, targets.map((r) => h("option", { value: r.id }, r.full_name)));
          wrap.append(h(
            "div",
            { class: "row" },
            h("label", {}, "نقل إلى المندوب", sel),
            h("button", { class: "secondary", onclick: () => {
              const ids = [...checks].filter(([, cb]) => cb.checked).map(([cid]) => cid);
              if (!ids.length) return alert("حدّد عميلاً واحداً على الأقل");
              if (confirm(`نقل ${ids.length} عميل إلى المندوب المختار؟`)) run(() => api("POST", "/api/org/transfer", { customer_ids: ids, to_rep_id: Number(sel.value) }), { okMessage: (r) => `نُقل ${r.moved} عميل` });
            } }, "نقل المحدد"),
            fromRepId && h("button", { class: "danger", onclick: () => {
              if (confirm(`نقل كل عملاء هذا المندوب (${list.length}) إلى المندوب المختار؟`)) run(() => api("POST", "/api/org/transfer", { from_rep_id: fromRepId, to_rep_id: Number(sel.value) }), { okMessage: (r) => `نُقل ${r.moved} عميل` });
            } }, "نقل كل عملائه")
          ));
        } else wrap.append(h("p", { class: "muted" }, "لا يوجد مندوب آخر فعّال بنفس الفرع للنقل إليه."));
      }
      return wrap;
    };
    if (tree.branches.length === 1) opened.add(`br:${tree.branches[0].id}`);
    for (const b of tree.branches) {
      const repNodes = b.reps.map((r) => node(`rep:${r.id}`, `${r.full_name}${r.is_active ? "" : " (معطّل)"} — ${r.customers_count} عميل`, async (body) => {
        const q = me.role === "rep" ? "/api/customers" : `/api/customers?rep_id=${r.id}`;
        body.append(customersTable((await api("GET", q)).customers, { repsInBranch: b.reps, fromRepId: r.id, branchId: b.id }));
      }, "rep-node"));
      const unassigned = b.unassigned_count > 0 && node(`un:${b.id}`, `بدون مندوب — ${b.unassigned_count} عميل`, async (body) => {
        const q = `/api/customers?unassigned=1${me.role === "admin" ? `&branch_id=${b.id}` : ""}`;
        body.append(customersTable((await api("GET", q)).customers, { repsInBranch: b.reps, fromRepId: null, branchId: b.id }));
      }, "rep-node warn-node");
      main.append(h("section", { class: "card" }, node(
        `br:${b.id}`,
        `${b.name}${b.governorate ? ` (${b.governorate})` : ""} — ${b.reps_count} مندوب — ${b.customers_count} عميل`,
        async (body) => {
          body.append(...repNodes, unassigned || "");
        },
        "branch-node"
      )));
    }
    if (!tree.branches.length) main.append(card("", h("p", { class: "muted" }, "لا توجد بيانات")));
  }

  // draft.js
  var MAX_AGE_MS = 7 * 24 * 3600 * 1e3;
  var SKIP_TYPES = /* @__PURE__ */ new Set(["password", "file", "hidden", "button", "submit"]);
  var mem = /* @__PURE__ */ new Map();
  var store = {
    get(k) {
      return mem.get(k) ?? null;
    },
    set(k, v) {
      mem.set(k, v);
    },
    del(k) {
      mem.delete(k);
    }
  };
  var storageKey = (key) => `draft:${state.me?.id ?? 0}:${key}`;
  var plainFields = (root) => [...root.querySelectorAll("input, select, textarea")].filter(
    (el) => !SKIP_TYPES.has(el.type) && !el.closest("[data-draft-skip]") && !el.closest(".items-editor")
  );
  var editors = (root) => [...root.querySelectorAll(".items-editor")];
  function capture(root) {
    return {
      fields: plainFields(root).map((el) => el.type === "checkbox" || el.type === "radio" ? el.checked : el.value),
      items: editors(root).map((e) => e._draft ? e._draft.get() : null)
    };
  }
  var same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function restore(root, snap) {
    const fields = plainFields(root);
    if (fields.length !== snap.fields.length) return false;
    fields.forEach((el, i) => {
      const v = snap.fields[i];
      if (el.type === "checkbox" || el.type === "radio") el.checked = !!v;
      else if (el.tagName === "SELECT") {
        if ([...el.options].some((o) => o.value === v)) el.value = v;
      } else el.value = v;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    editors(root).forEach((e, i) => {
      if (e._draft && snap.items[i]) e._draft.set(snap.items[i]);
    });
    return true;
  }
  function clearDraft(key) {
    store.del(storageKey(key));
  }
  function attachDraft(root, key) {
    const k = storageKey(key);
    root._draftKey = key;
    let timer = null;
    const pristine = capture(root);
    const save = () => {
      if (!root.isConnected) return;
      const snap2 = capture(root);
      if (same(snap2, pristine)) return store.del(k);
      store.set(k, JSON.stringify({ t: Date.now(), ...snap2 }));
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 300);
    };
    root.addEventListener("input", later);
    root.addEventListener("change", later);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) save();
    });
    const raw = store.get(k);
    if (!raw) return;
    let snap;
    try {
      snap = JSON.parse(raw);
    } catch {
      return store.del(k);
    }
    if (!snap || Date.now() - snap.t > MAX_AGE_MS) return store.del(k);
    if (!restore(root, snap)) return store.del(k);
    const banner = h(
      "div",
      { class: "draft-banner" },
      h("span", {}, `استُرجعت بيانات لم تُحفظ بعد (${fmtTime(new Date(snap.t).toISOString().slice(0, 19).replace("T", " "))})`),
      h("button", { type: "button", class: "link", onclick: () => {
        store.del(k);
        state.refresh();
      } }, "مسح وبدء من جديد")
    );
    root.prepend(banner);
  }
  function attachAll(main, tab2) {
    [...main.querySelectorAll("form:not([data-nodraft])")].forEach((form, i) => {
      attachDraft(form, `${tab2}:${i}:${plainFields(form).length}`);
    });
  }
  var lastSubmitted = null;
  document.addEventListener("submit", (e) => {
    lastSubmitted = e.target;
  }, true);
  function clearSubmittedDraft() {
    if (lastSubmitted && lastSubmitted._draftKey) clearDraft(lastSubmitted._draftKey);
    lastSubmitted = null;
  }

  // app.js
  var app = document.getElementById("app");
  var tab = null;
  var dashSection = "happened";
  function tabsFor(role) {
    const all = [
      ["branches", role === "admin" ? "الفروع" : "فرعي", ["admin", "branch_manager"]],
      ["users", "المستخدمون", ["admin", "branch_manager"]],
      ["products", "المنتجات", ["admin", "branch_manager", "accountant", "storekeeper", "rep"]],
      ["prices", "الأسعار", ["admin", "branch_manager", "accountant", "rep"]],
      ["customers", role === "rep" ? "عملائي" : "العملاء", ["admin", "branch_manager", "accountant", "rep"]],
      ["org", "الهيكل", ["admin", "branch_manager", "accountant", "rep"]],
      ["invoices", role === "rep" ? "فاتورة / فواتيري" : "الفواتير", ["admin", "branch_manager", "accountant", "rep"]],
      ["returns", "المرتجعات", ["admin", "branch_manager", "rep"]],
      ["purchases", "المشتريات", ["admin", "branch_manager", "accountant"]],
      ["accounts", "الحسابات والدفعات", ["admin", "branch_manager", "accountant", "rep"]],
      ["ledger", role === "rep" ? "ذمتي" : "ذمم المندوبين", ["admin", "branch_manager", "accountant", "rep"]],
      ["reports", "التقارير", ["admin", "branch_manager", "accountant"]],
      ["rates", "الصرف والخصومات", ["admin", "branch_manager", "accountant"]],
      ["stock", role === "rep" ? "المواد المتوفرة" : "المخزون", ["admin", "branch_manager", "accountant", "storekeeper", "rep"]],
      ["loading", role === "rep" ? "جلستي" : "التحميل اليومي", ["admin", "branch_manager", "storekeeper", "rep"]],
      ["variances", "تقرير الفروقات", ["admin", "branch_manager"]],
      ["dashboard", "لوحة الإدارة", ["admin", "branch_manager", "accountant"]],
      ["audit", "سجل العمليات", ["admin"]],
      ["backup", "النسخ الاحتياطي", ["admin"]],
      ["account", "حسابي", ["admin", "branch_manager", "accountant", "storekeeper", "rep"]]
    ];
    return all.filter(([, , roles]) => roles.includes(role)).map(([key, label]) => [key, label]);
  }
  var VIEWS = {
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
    account: (main) => viewAccount(main)
  };
  function showLogin(message) {
    state.me = null;
    clearTimeout(idleTimer);
    const user = h("input", { name: "username", autocomplete: "username", required: true, autofocus: true });
    const pass = h("input", { name: "password", type: "password", autocomplete: "current-password", required: true });
    const error = flashBox();
    if (message) error.append(h("div", { class: "flash err" }, message));
    const form = h(
      "form",
      {
        onsubmit: async (e) => {
          e.preventDefault();
          try {
            state.me = (await api("POST", "/api/login", { username: user.value, password: pass.value })).user;
            tab = null;
            render();
          } catch (err) {
            flash(err.message);
            pass.value = "";
          }
        }
      },
      field("اسم المستخدم", user),
      field("كلمة السر", pass),
      h("button", { class: "primary", type: "submit" }, "دخول")
    );
    app.replaceChildren(
      h(
        "div",
        { class: "login-wrap" },
        h(
          "div",
          { class: "card login-card" },
          h("h1", {}, "نظام المبيعات والتوزيع"),
          h("p", {}, "سجّل الدخول للمتابعة"),
          error,
          form
        )
      )
    );
  }
  function showForcedChange() {
    const cur = h("input", { type: "password", required: true, autocomplete: "current-password" });
    const next = h("input", { type: "password", required: true, autocomplete: "new-password", minlength: "10" });
    const again = h("input", { type: "password", required: true, autocomplete: "new-password", minlength: "10" });
    const error = flashBox();
    app.replaceChildren(h("div", { class: "login-wrap" }, h(
      "div",
      { class: "card login-card" },
      h("h1", {}, "غيّر كلمة السر"),
      h("p", {}, "كلمتك الحالية مؤقتة. اختر كلمة سر خاصة بك للمتابعة (10 أحرف على الأقل، بدون اسم المستخدم)."),
      error,
      h(
        "form",
        {
          "data-nodraft": true,
          onsubmit: async (e) => {
            e.preventDefault();
            if (next.value !== again.value) return flash("كلمتا السر الجديدتان غير متطابقتين");
            try {
              await api("POST", "/api/me/password", { current_password: cur.value, new_password: next.value });
              state.me.must_change_password = false;
              render();
            } catch (err) {
              if (err.status === 401) return showLogin("انتهت الجلسة، سجّل الدخول من جديد");
              flash(err.message);
            }
          }
        },
        field("كلمة السر المؤقتة الحالية", cur),
        field("كلمة السر الجديدة", next),
        field("أعد كتابة الجديدة", again),
        h("button", { class: "primary", type: "submit" }, "حفظ ومتابعة"),
        h("button", { class: "link", type: "button", onclick: async () => {
          await api("POST", "/api/logout").catch(() => {
          });
          showLogin();
        } }, "خروج")
      )
    )));
  }
  var IDLE_MS = 30 * 60 * 1e3;
  var idleTimer = null;
  function armIdle() {
    clearTimeout(idleTimer);
    if (!state.me) return;
    idleTimer = setTimeout(async () => {
      await api("POST", "/api/logout").catch(() => {
      });
      showLogin("تم تسجيل الخروج لعدم النشاط. ما كتبته في النماذج محفوظ على جهازك.");
    }, IDLE_MS);
    idleTimer.unref?.();
  }
  for (const ev of ["click", "keydown", "touchstart", "pointerdown"]) window.addEventListener(ev, armIdle, { passive: true });
  var go = (key, close) => {
    close?.();
    tab = key;
    flashClear();
    render();
  };
  var logout = async () => {
    await api("POST", "/api/logout").catch(() => {
    });
    showLogin();
  };
  var kv = (k, v, cls = "") => h("div", { class: `kv ${cls}` }, h("span", {}, k), h("b", {}, v));
  var agoText = (iso) => {
    if (!iso) return "لا يوجد";
    const hrs = (Date.now() - new Date(iso).getTime()) / 36e5;
    return hrs < 1 ? "قبل أقل من ساعة" : hrs < 48 ? `قبل ${Math.round(hrs)} ساعة` : `قبل ${Math.round(hrs / 24)} يوماً`;
  };
  function homeMenu(tabs, labelOf) {
    const homeKeys = new Set(HOME_GROUPS.flatMap(([, items]) => items.map(([k]) => k)));
    return dropdown({
      key: "home",
      label: "الرئيسية",
      ic: "home",
      current: homeKeys.has(tab),
      build: (panel, close) => {
        let i = 0;
        for (const [title, items] of HOME_GROUPS) {
          const shown = items.filter(([k]) => labelOf.has(k));
          if (!shown.length) continue;
          panel.append(h("div", { class: "dd-head" }, title));
          for (const [k, ic] of shown) panel.append(menuItem({ label: labelOf.get(k), ic, active: k === tab, onclick: () => go(k, close) }, i++));
        }
      }
    });
  }
  function dashboardMenu() {
    const icons = { happened: "clock", now: "eye", will: "spark" };
    return dropdown({
      key: "dash",
      label: "لوحة الإدارة",
      ic: "dash",
      current: tab === "dashboard",
      build: (panel, close) => {
        panel.append(h("div", { class: "dd-head" }, "تابع كل شيء بالأرقام والرسوم"));
        DASH_SECTIONS.forEach(([k, label], i) => panel.append(menuItem({ label, ic: icons[k], active: tab === "dashboard" && dashSection === k, onclick: () => {
          dashSection = k;
          go("dashboard", close);
        } }, i)));
      }
    });
  }
  function backupMenu() {
    return dropdown({
      key: "backup",
      label: "النسخ الاحتياطي",
      ic: "shield",
      wide: true,
      current: tab === "backup",
      build: async (panel, close) => {
        panel.append(h("p", { class: "muted pad" }, "جارٍ تحميل معلومات النسخ..."));
        try {
          const { backups, newest, info } = await api("GET", "/api/admin/backups");
          const ageH = newest ? (Date.now() - new Date(newest).getTime()) / 36e5 : null;
          const stale = ageH === null || ageH > 36;
          const lowDisk = info.disk && info.disk.free / info.disk.total < 0.1;
          panel.replaceChildren(
            h(
              "div",
              { class: stale || lowDisk ? "bk-state bad" : "bk-state good" },
              h("b", {}, stale ? ageH === null ? "لا توجد نسخة احتياطية!" : "النسخ متأخرة" : "النسخ الاحتياطي سليم"),
              h("small", {}, `آخر نسخة: ${agoText(newest)}`)
            ),
            lowDisk && h("p", { class: "flash err" }, "المساحة الحرة على القرص أقل من 10%. النسخ قد تفشل."),
            h(
              "div",
              { class: "kv-grid" },
              kv("عدد النسخ المحفوظة", String(info.count)),
              kv("حجم كل النسخ", fmtBytes(info.total_size)),
              kv("حجم القاعدة الحالية", fmtBytes(info.db_size)),
              kv("المساحة الحرة بالقرص", info.disk ? fmtBytes(info.disk.free) : "غير معروفة"),
              kv("النسخة القادمة المتوقعة", info.next_expected ? new Date(info.next_expected).toLocaleString("en-GB") : "—"),
              kv("آخر تنزيل يدوي", info.last_download ? agoText(`${info.last_download.replace(" ", "T")}Z`) : "لم تُنزَّل نسخة بعد")
            ),
            h("div", { class: "kv wide-kv" }, h("span", {}, "الجدولة"), h("b", {}, info.schedule)),
            h("div", { class: "kv wide-kv" }, h("span", {}, "مدة الاحتفاظ"), h("b", {}, info.retention)),
            h("div", { class: "kv wide-kv" }, h("span", {}, "مكان الحفظ على الخادم"), h("b", { class: "ltr" }, info.folder)),
            h("p", { class: "muted pad-s" }, "النسخ داخل نفس الجهاز تضيع معه إن تلف. نزّل نسخة دورياً واحفظها خارجه."),
            h(
              "div",
              { class: "row dd-actions" },
              h("button", { class: "primary", type: "button", onclick: async (e) => {
                e.target.disabled = true;
                try {
                  flash(`نُزّلت النسخة ${await download()}`, "ok");
                } catch (err) {
                  flash(err.message);
                } finally {
                  e.target.disabled = false;
                }
              } }, "تنزيل نسخة جديدة الآن"),
              h("button", { class: "secondary", type: "button", onclick: () => go("backup", close) }, "صفحة النسخ الكاملة")
            )
          );
        } catch (err) {
          panel.replaceChildren(h("p", { class: "flash err" }, err.message));
        }
      }
    });
  }
  function profileMenu(me) {
    return dropdown({
      key: "me",
      label: "حسابي",
      ic: "user",
      current: tab === "account",
      build: (panel, close) => {
        panel.append(
          h(
            "div",
            { class: "profile" },
            h("span", { class: "avatar big" }, initial(me.full_name)),
            h("div", {}, h("b", {}, me.full_name), h("small", {}, ROLE_LABELS[me.role]))
          ),
          h(
            "div",
            { class: "kv-grid" },
            kv("اسم المستخدم", me.username || "—", "ltr"),
            kv("الفرع", me.branch_name || "كل الفروع"),
            kv("الهاتف", me.phone || "—", "ltr")
          ),
          menuItem({ label: "الملف الشخصي وتغيير كلمة السر", ic: "key", active: tab === "account", onclick: () => go("account", close) }, 0)
        );
      }
    });
  }
  async function render() {
    const me = state.me;
    armIdle();
    if (me.must_change_password) return showForcedChange();
    const tabs = tabsFor(me.role);
    const labelOf = new Map(tabs);
    const canDash = labelOf.has("dashboard");
    if (!tabs.some(([key]) => key === tab)) tab = canDash ? "dashboard" : tabs[0][0];
    const main = h("main", { class: "page-in" }, flashBox());
    app.replaceChildren(
      h(
        "header",
        { class: "top" },
        h("div", { class: "brand" }, "نظام المبيعات والتوزيع"),
        h(
          "nav",
          { class: "menu-bar" },
          homeMenu(tabs, labelOf),
          canDash && dashboardMenu(),
          labelOf.has("backup") && backupMenu(),
          profileMenu(me)
        )
      ),
      main,
      userDock(me, logout)
    );
    try {
      await VIEWS[tab](main, { me, section: dashSection, goSection: (k) => {
        dashSection = k;
        render();
      } });
      attachAll(main, tab);
    } catch (err) {
      if (err.status === 401) return showLogin("انتهت الجلسة، سجّل الدخول من جديد");
      main.append(card("", h("p", { class: "muted" }, "تعذّر تحميل الصفحة.")));
      flash(err.message);
    }
  }
  function flashClear() {
    document.getElementById("flash")?.replaceChildren();
  }
  state.refresh = render;
  state.goTab = (key) => {
    tab = key;
    flashClear();
    render();
  };
  state.onSuccess = clearSubmittedDraft;
  state.relogin = () => showLogin("انتهت الجلسة، سجّل الدخول من جديد");
  (async () => {
    try {
      state.me = (await api("GET", "/api/me")).user;
      render();
    } catch {
      showLogin();
    }
  })();
})();
