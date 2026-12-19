(function () {
  const API = 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  const getSiteUrl = () => { const u = String((STATE && STATE.settings && STATE.settings.siteUrl) || '').trim() || (window.location.origin + window.location.pathname.replace(/[^/]*$/, '')); return u.endsWith('/') ? u : (u + '/'); };
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  let PIN = '';
  let STATE = null;

  // Capture PIN & state automatically from admin.html's own fetch calls
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const hdrs = init && init.headers;
      if (hdrs) {
        const p = hdrs['X-Admin-Pin'] || hdrs['x-admin-pin'] || (typeof hdrs.get === 'function' ? hdrs.get('X-Admin-Pin') : '');
        if (p) PIN = String(p).trim();
      }
      if (init && init.method === 'POST' && url.endsWith('/api/admin/products') && typeof init.body === 'string') {
        const parsed = JSON.parse(init.body);
        const subVal = document.getElementById('pSubCat')?.value || '';
        if (subVal && subVal !== '__ADD_NEW_SUB__') parsed.subCategory = subVal;
        const checkedUses = Array.from(document.querySelectorAll('.v33-use-cb:checked')).map(cb => cb.value);
        if (checkedUses.length) parsed.useCases = checkedUses;
        init = { ...init, body: JSON.stringify(parsed) };
      }
    } catch {}
    const res = await origFetch(input, init);
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.includes('/api/admin/state') && res.ok) {
        res.clone().json().then(d => { STATE = d; applyStaffMode(); }).catch(() => {});
      }
    } catch {}
    return res;
  };

  function findStoredPin() {
    if (PIN) return PIN;
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i) || '';
        if (/pin/i.test(k)) {
          const v = String(store.getItem(k) || '').trim();
          if (v && v.length >= 4 && v.length <= 20) { PIN = v; return PIN; }
        }
      }
    }
    return '';
  }

  async function api(path, method = 'GET', body = null) {
    const pin = findStoredPin();
    const opts = { method, headers: { 'Content-Type': 'application/json', 'X-Admin-Pin': pin } };
    if (body !== null) opts.body = JSON.stringify(body);
    const r = await window.fetch(API + path, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
    return d;
  }

  async function ensureState(force = false) {
    if (!STATE || force) {
      if (!findStoredPin()) return null;
      STATE = await api('/api/admin/state', 'GET');
    }
    return STATE;
  }

  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    el.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2.5 rounded-2xl text-xs font-black text-white shadow-xl ' + (type === 'error' ? 'bg-rose-600' : 'bg-emerald-600');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function openBox(html, wide = false) {
    closeBox();
    const wrap = document.createElement('div');
    wrap.id = 'v30ModalWrap';
    wrap.className = 'fixed inset-0 z-[9990] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3';
    wrap.innerHTML = `<div class="bg-white rounded-3xl ${wide ? 'max-w-2xl' : 'max-w-lg'} w-full p-5 shadow-2xl relative" dir="rtl"><button type="button" id="v30CloseBtn" class="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-black text-slate-600">\u2715</button>${html}</div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap) closeBox(); });
    document.body.appendChild(wrap);
    document.getElementById('v30CloseBtn').onclick = closeBox;
  }
  function closeBox() { document.getElementById('v30ModalWrap')?.remove(); }

  function parseDec(v) { return Number(String(v || '').replace(/[^\d.\-]/g, '')) || 0; }

  function getCats() {
    const list = STATE?.settings?.storeCategories;
    return (Array.isArray(list) && list.length) ? list.slice() : ['موبايلات جديدة', 'مستعملة نظيفة', 'إكسسوارات', 'تشريجات إنترنت', 'صيانة وشاشات'];
  }
  function getSubMap() {
    const m = STATE?.settings?.subCategories;
    return (m && typeof m === 'object') ? JSON.parse(JSON.stringify(m)) : {};
  }
  function triggerRefresh() {
    const refBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('تحديث'));
    if (refBtn) refBtn.click();
  }

  async function saveNewCategory(name) {
    const clean = String(name || '').trim();
    if (!clean) return '';
    await ensureState();
    const cats = getCats();
    if (cats.includes(clean)) { toast('هذا القسم موجود مسبقاً', 'error'); return clean; }
    cats.push(clean);
    await api('/api/admin/settings', 'PUT', { storeCategories: cats });
    if (STATE && STATE.settings) STATE.settings.storeCategories = cats;
    toast('تمت إضافة القسم: ' + clean + ' ✓');
    return clean;
  }

  async function saveNewSubCategory(parentCat, subName) {
    const p = String(parentCat || '').trim(), s = String(subName || '').trim();
    if (!p || !s) return '';
    await ensureState();
    const map = getSubMap();
    if (!Array.isArray(map[p])) map[p] = [];
    if (map[p].includes(s)) { toast('هذا القسم الفرعي موجود مسبقاً', 'error'); return s; }
    map[p].push(s);
    await api('/api/admin/settings', 'PUT', { subCategories: map });
    if (STATE && STATE.settings) STATE.settings.subCategories = map;
    toast('تمت إضافة الفرعي: ' + s + ' داخل ' + p + ' ✓');
    return s;
  }

  async function openCatManagerModal() {
    try { await ensureState(true); } catch (e) { return toast(e.message, 'error'); }
    const cats = getCats(), subMap = getSubMap(), prods = STATE?.products || [];
    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-1">📁 إدارة الأقسام والأقسام الفرعية (الماركات)</h3>
      <p class="text-xs text-slate-500 mb-3">أضف قسماً رئيسياً (مثل: شواحن، سماعات) وداخله أضف ماركات/أقساماً فرعية (مثل: Anker، Apple، Baseus).</p>
      <form id="v30NewCatForm" class="flex gap-2 mb-3">
        <input id="v30NewCatIn" type="text" required placeholder="اسم قسم رئيسي جديد..." class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">+ قسم</button>
      </form>
      <div class="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
        ${cats.map(cat => {
          const cnt = prods.filter(p => p.category === cat).length;
          const subs = Array.isArray(subMap[cat]) ? subMap[cat] : [];
          return `<div class="p-2.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-black text-slate-900">${esc(cat)} <span class="text-[10px] font-bold text-slate-400">(${cnt} منتج)</span></span>
              <div class="flex items-center gap-1">
                <button type="button" data-addsub="${esc(cat)}" class="v31-add-sub px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold">+ فرعي/ماركة</button>
                ${cats.length > 1 ? `<button type="button" data-delcat="${esc(cat)}" class="v30-del-cat px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">حذف</button>` : ''}
              </div>
            </div>
            ${subs.length ? `<div class="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70">${subs.map(sb => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700">${esc(sb)}<button type="button" data-pcat="${esc(cat)}" data-delsub="${esc(sb)}" class="v31-del-sub text-rose-500 font-black">×</button></span>`).join('')}</div>` : '<p class="text-[10px] text-slate-400">اضغط + فرعي/ماركة لإضافة أقسام فرعية داخله.</p>'}
          </div>`;
        }).join('')}
      </div>
    `);
    document.getElementById('v30NewCatForm').onsubmit = async (ev) => {
      ev.preventDefault();
      try { await saveNewCategory(document.getElementById('v30NewCatIn').value); openCatManagerModal(); triggerRefresh(); } catch (e) { toast(e.message, 'error'); }
    };
    document.querySelectorAll('.v31-add-sub').forEach(btn => {
      btn.onclick = async () => {
        const p = btn.dataset.addsub;
        const val = prompt('اسم القسم الفرعي / الماركة داخل (' + p + ') — مثال: Anker أو Apple:');
        if (!val || !val.trim()) return;
        try { await saveNewSubCategory(p, val.trim()); openCatManagerModal(); triggerRefresh(); } catch (e) { toast(e.message, 'error'); }
      };
    });
    document.querySelectorAll('.v31-del-sub').forEach(btn => {
      btn.onclick = async () => {
        const map = getSubMap();
        map[btn.dataset.pcat] = (map[btn.dataset.pcat] || []).filter(x => x !== btn.dataset.delsub);
        await api('/api/admin/settings', 'PUT', { subCategories: map });
        if (STATE && STATE.settings) STATE.settings.subCategories = map;
        toast('تم حذف القسم الفرعي ✓'); openCatManagerModal();
      };
    });
    document.querySelectorAll('.v30-del-cat').forEach(btn => {
      btn.onclick = async () => {
        const target = btn.dataset.delcat;
        if (!confirm('حذف القسم "' + target + '"؟')) return;
        const next = getCats().filter(x => x !== target);
        if (!next.length) return;
        await api('/api/admin/settings', 'PUT', { storeCategories: next });
        toast('تم حذف القسم ✓'); openCatManagerModal(); triggerRefresh();
      };
    });
  }

  async function openQuickInvoiceModal() {
    try { await ensureState(true); } catch (e) { return toast(e.message, 'error'); }
    const custs = STATE?.customers || [];
    const defaultPct = Number(STATE?.settings?.loyalty?.cashbackPercent ?? 3);
    let custMode = 'existing';
    let cart = [];
    window.__v94InvoiceItems = [];

    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-2">🧾 تسجيل فاتورة وكاش باك</h3>
      <div class="grid grid-cols-2 gap-1.5 mb-3 text-xs">
        <button type="button" id="qiTabExist" class="py-2 rounded-xl font-black bg-blue-600 text-white shadow-sm">👤 زبون مسجّل</button>
        <button type="button" id="qiTabNew" class="py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200">✨ زبون جديد (فوراً)</button>
      </div>
      <form id="v31QInvF" class="space-y-2.5 text-xs max-h-[78vh] overflow-y-auto pr-0.5">
        <div id="qiExistWrap" class="space-y-1.5">
          <input id="qiSearch" type="search" placeholder="🔍 ابحث بالاسم أو الهاتف أو الرقم التعريفي (CUST)..." class="w-full px-3 py-2 rounded-xl bg-white border border-sky-200 focus:border-blue-500 focus:outline-none text-xs text-slate-900" />
          <select id="qiCust" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900">
            ${custs.length ? custs.map(c => `<option value="${esc(c.phone)}">${esc(c.name)} (${/^00\d{6}$/.test(c.phone) ? 'بدون رقم' : esc(c.phone)} • ${esc(c.id || '')}) — $${Number(c.balance || 0).toFixed(2)}</option>`).join('') : '<option value="">لا يوجد زبائن مسجلون بعد</option>'}
          </select>
          <div id="qiCustDebtSummary" class="text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"></div>
        </div>
        <div id="qiNewWrap" class="hidden space-y-2 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
          <input id="qiNewName" type="text" placeholder="اسم الزبون الجديد (مطلوب)" class="w-full px-3 py-2.5 rounded-xl bg-white border border-emerald-300 font-bold text-slate-900" />
          <input id="qiNewPhone" type="tel" placeholder="رقم الهاتف — اختياري (تقدر تضيفه لاحقاً)" class="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900" />
          <p class="text-[10px] text-emerald-800 font-bold">💡 سيُحفظ الزبون تلقائياً مع فاتورته، ولو ما لحقت تسأله عن رقمه تقدر تضيفه لاحقاً من «تعديل».</p>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <select id="qiMode" class="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900">
            <option value="percent">نسبة مئوية (%)</option>
            <option value="fixed">مبلغ ثابت ($)</option>
          </select>
          <input id="qiPct" type="text" inputmode="decimal" value="${defaultPct}" placeholder="%" class="px-3 py-2.5 rounded-xl bg-sky-50 border border-sky-300 font-black text-blue-900 text-sm" />
          <input id="qiFixed" type="text" inputmode="decimal" placeholder="كاش باك ثابت $" class="hidden px-3 py-2.5 rounded-xl bg-sky-50 border border-blue-400 font-black text-blue-900 text-sm" />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <input id="qiAmt" type="text" inputmode="decimal" required placeholder="قيمة الفاتورة $" class="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-black text-sm text-slate-900" />
          <div class="px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-black flex items-center justify-between">
            <span class="text-[11px]">الكاش باك:</span>
            <span id="qiPrevVal" class="text-sm">$0.00</span>
          </div>
        </div>

        <div id="qiCardBox" class="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
          <label class="flex items-center justify-between gap-2 text-xs font-extrabold text-blue-950 cursor-pointer">
            <span class="flex items-center gap-1.5">
              <input id="qiUseCardCb" type="checkbox" class="rounded border-blue-400 text-blue-700" />
              💳 خصم من رصيد بطاقة الزبون مباشرة
            </span>
            <span id="qiAvailBadge" class="text-[11px] px-2 py-0.5 rounded-full bg-white border border-sky-200 text-emerald-700">متاح: $0.00</span>
          </label>
          <div id="qiDeductWrap" class="hidden space-y-1.5 pt-1">
            <div class="flex gap-1.5">
              <input id="qiDeductAmt" type="text" inputmode="decimal" placeholder="المبلغ المخصوم $" class="flex-1 px-3 py-1.5 rounded-lg bg-white border border-blue-300 font-bold text-slate-900" />
              <button type="button" id="qiDeductMax" class="px-2.5 py-1.5 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 text-[11px] font-bold">كامل الرصيد</button>
            </div>
            <div class="flex items-center justify-between text-xs bg-white rounded-lg px-2.5 py-1.5 border border-sky-100">
              <span class="text-slate-600 font-bold">المطلوب كاش من الزبون:</span>
              <strong id="qiNetCash" class="text-blue-800 text-sm">$0.00</strong>
            </div>
          </div>
        </div>

        <div class="space-y-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="text-[12px] font-black text-slate-800">⚡ اختر القسم لإضافة خدمة أو أكثر للفاتورة:</div>
          </div>
          <div class="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 text-[12px]">
            <button type="button" data-qcat="alfa" class="qi-cat-btn py-2 px-1 rounded-lg font-black">🔴 ألفا</button>
            <button type="button" data-qcat="touch" class="qi-cat-btn py-2 px-1 rounded-lg font-black">🔵 تاتش</button>
            <button type="button" data-qcat="ushare" class="qi-cat-btn py-2 px-1 rounded-lg font-black">📡 يوشير 1323</button>
            <button type="button" data-qcat="store" class="qi-cat-btn py-2 px-1 rounded-lg font-black">🏪 المتجر</button>
          </div>
          <div id="qiSubCatRow" class="hidden flex-wrap gap-1.5"></div>
          <div class="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-dashed border-slate-300">
            <span class="text-[11px] font-bold text-slate-600 shrink-0">📱 رقم ثاني للتشريج:</span>
            <input id="qiTargetPhone" type="tel" placeholder="اختياري — اتركه فارغاً للتشريج على رقم الزبون" class="flex-1 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold bg-slate-50" />
          </div>
          <div id="qiQuickUsdWrap" class="hidden p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-black text-slate-700" id="qiQuickUsdLbl">💵 تعبئة دولارات رصيد (اضغط لإضافة للفاتورة):</span>
              <button type="button" id="qiUsdEditRatesBtn" class="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold">⚙️ تعديل 1$/2$/3$</button>
            </div>
            <div id="qiUsdRatesEdit" class="hidden grid grid-cols-3 gap-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px]">
              <label class="block font-bold text-slate-700">1$ (ألف ل.ل):<input id="qiR1" type="number" class="w-full mt-0.5 px-2 py-1 rounded border bg-white font-black" /></label>
              <label class="block font-bold text-slate-700">2$ (ألف ل.ل):<input id="qiR2" type="number" class="w-full mt-0.5 px-2 py-1 rounded border bg-white font-black" /></label>
              <label class="block font-bold text-slate-700">3$ (ألف ل.ل):<input id="qiR3" type="number" class="w-full mt-0.5 px-2 py-1 rounded border bg-white font-black" /></label>
            </div>
            <div class="flex flex-wrap gap-1.5 items-center">
              ${[1, 2, 3, 4, 5, 6, 7, 10].map(v => `<button type="button" data-qusd="${v}" class="qi-usd-btn px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-200 text-emerald-800 font-black text-xs">+$${v}</button>`).join('')}
              <div class="flex items-center gap-1 mr-auto">
                <input id="qiCustomUsd" type="text" inputmode="decimal" placeholder="عدد $" class="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50" />
                <button type="button" id="qiCustomUsdGo" class="px-2 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-bold">+ إضافة</button>
              </div>
            </div>
            <div id="qiUsdLbpInfo" class="hidden text-[11px] font-black text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5"></div>
          </div>
          <input id="qiProdSearch" type="search" placeholder="🔍 ابحث داخل القسم..." class="w-full px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs" />
          <div id="qiProdList" class="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-0.5"></div>
          <div id="qiDaysPresetWrap" class="hidden flex-wrap items-center gap-1.5 p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px]"></div>
          <div id="qiCartBox" class="hidden p-2.5 rounded-xl bg-white border border-blue-200 space-y-2"></div>
        </div>

        <input id="qiTtl" type="text" placeholder="وصف الفاتورة (يتعبأ تلقائياً أو اكتب يدوياً)" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-bold" />
        <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-black text-amber-950">💳 طريقة الدفع:</span>
            <div class="flex gap-1.5">
              <button type="button" id="qiPayCashBtn" class="px-3 py-1 rounded-lg text-[11px] font-black bg-blue-600 text-white">✓ كاش</button>
              <button type="button" id="qiPayDebtBtn" class="px-3 py-1 rounded-lg text-[11px] font-black bg-white border border-amber-300 text-amber-900">📒 دين / دفعة جزئية</button>
            </div>
          </div>
          <div id="qiDebtPayBox" class="hidden space-y-1.5 pt-1 border-t border-amber-200">
            <div class="grid grid-cols-2 gap-2">
              <input id="qiDebtPaidUsd" type="text" inputmode="decimal" placeholder="مدفوع الآن $ (اختياري)" class="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-num font-bold text-slate-900" />
              <input id="qiDebtPaidLbp" type="text" inputmode="decimal" placeholder="أو بالليرة ل.ل. (مثال 900000)" class="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-num font-bold text-slate-900" />
            </div>
            <div id="qiDebtRemPreview" class="text-[11px] font-black text-rose-700"></div>
          </div>
        </div>
        <label class="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer"><input id="qiSt" type="checkbox" checked class="rounded" /> ⭐ إضافة +1 ختم تلقائياً مع الفاتورة</label>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <button type="submit" id="qiCashSubmitBtn" class="sm:col-span-2 py-2.5 rounded-xl bg-gradient-to-l from-blue-700 to-sky-600 hover:from-blue-800 hover:to-sky-700 text-white font-black text-sm shadow-sm">✓ تسجيل الفاتورة وتحديث الرصيد</button>
          <button type="button" id="qiDebtSubmitBtn" class="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm shadow-sm">📒 تسجيل كدين</button>
        </div>
      </form>
    `, true);

    const sel = document.getElementById('qiCust');
    const searchIn = document.getElementById('qiSearch');
    const modeSel = document.getElementById('qiMode');
    const pctIn = document.getElementById('qiPct');
    const fixIn = document.getElementById('qiFixed');
    const amtIn = document.getElementById('qiAmt');
    const ttlIn = document.getElementById('qiTtl');
    const prevVal = document.getElementById('qiPrevVal');
    const cardBox = document.getElementById('qiCardBox');
    const useCardCb = document.getElementById('qiUseCardCb');
    const availBadge = document.getElementById('qiAvailBadge');
    const deductWrap = document.getElementById('qiDeductWrap');
    const deductIn = document.getElementById('qiDeductAmt');
    const netCashEl = document.getElementById('qiNetCash');

    const getCurCust = () => custMode === 'existing' ? custs.find(c => c.phone === sel.value) : null;
    const debtSummaryEl = document.getElementById('qiCustDebtSummary');
    const debtPaidUsdIn = document.getElementById('qiDebtPaidUsd');
    const debtPaidLbpIn = document.getElementById('qiDebtPaidLbp');
    const debtRemPreview = document.getElementById('qiDebtRemPreview');
    const debtPayBox = document.getElementById('qiDebtPayBox');
    let qiPayMode = 'cash';
    const getLbpRate = () => Number(STATE?.settings?.lbpRate) || 90000;

    const updateCustDebtSummary = () => {
      if (!debtSummaryEl) return;
      const c = getCurCust();
      if (!c) { debtSummaryEl.textContent = ''; debtSummaryEl.classList.add('hidden'); return; }
      debtSummaryEl.classList.remove('hidden');
      const normP = p => String(p || '').replace(/\D/g, '').replace(/^961/, '').replace(/^0+/, '');
      const cp = normP(c.phone);
      const cDebts = (STATE?.debts || []).filter(d => (cp && normP(d.customerPhone) === cp) || (c.name && d.customerName === c.name));
      if (!cDebts.length) {
        debtSummaryEl.className = 'text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800';
        debtSummaryEl.textContent = '✓ لا توجد ديون مسجلة على هذا الزبون';
        return;
      }
      const paidTot = cDebts.reduce((s, d) => s + Number(d.status === 'settled' || d.paid ? (d.totalAmount || d.amount || 0) : (d.paidAmount || 0)), 0);
      const remTot = cDebts.reduce((s, d) => (d.status === 'settled' || d.paid) ? s : s + Math.max(0, Number(d.remainingAmount ?? ((d.totalAmount || d.amount || 0) - (d.paidAmount || 0)))), 0);
      debtSummaryEl.className = remTot > 0
        ? 'text-[11px] font-extrabold px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-wrap gap-2 justify-between'
        : 'text-[11px] font-extrabold px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex flex-wrap gap-2 justify-between';
      debtSummaryEl.innerHTML = `<span>📒 ديون سابقة: <b>${cDebts.length}</b> • متبقي: <b>$${remTot.toFixed(2)}</b></span><span class="text-emerald-700">مدفوع سابقاً: <b>$${paidTot.toFixed(2)}</b></span>`;
    };

    const updateDebtRem = () => {
      if (!debtRemPreview) return;
      const tot = parseDec(amtIn.value);
      const paid = Math.min(tot, Math.max(0, parseDec(debtPaidUsdIn?.value)));
      const rem = Math.max(0, tot - paid);
      const rLbp = Math.round(rem * getLbpRate()).toLocaleString('en-US');
      debtRemPreview.textContent = `المدفوع الآن: $${paid.toFixed(2)} • المتبقي كدين: $${rem.toFixed(2)} (${rLbp} ل.ل.)`;
    };

    const recalc = () => {
      const c = getCurCust();
      const bal = c ? (Number(c.balance) || 0) : 0;
      availBadge.textContent = 'متاح: $' + bal.toFixed(2);
      const amt = parseDec(amtIn.value);
      let ded = 0;
      if (custMode === 'existing' && useCardCb.checked) {
        ded = Math.min(bal, amt, Math.max(0, parseDec(deductIn.value)));
      }
      const net = Math.max(0, amt - ded);
      netCashEl.textContent = '$' + net.toFixed(2);
      const credit = modeSel.value === 'fixed'
        ? Math.max(0, parseDec(fixIn.value))
        : Math.max(0, net * (Math.max(0, parseDec(pctIn.value)) / 100));
      prevVal.textContent = '$' + credit.toFixed(2);
      updateCustDebtSummary();
      updateDebtRem();
    };

    document.getElementById('qiTabExist').onclick = () => {
      custMode = 'existing';
      document.getElementById('qiTabExist').className = 'py-2 rounded-xl font-black bg-blue-600 text-white shadow-sm';
      document.getElementById('qiTabNew').className = 'py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200';
      document.getElementById('qiExistWrap').classList.remove('hidden');
      document.getElementById('qiNewWrap').classList.add('hidden');
      cardBox.classList.remove('hidden');
      recalc();
    };
    document.getElementById('qiTabNew').onclick = () => {
      custMode = 'new';
      document.getElementById('qiTabNew').className = 'py-2 rounded-xl font-black bg-emerald-600 text-white shadow-sm';
      document.getElementById('qiTabExist').className = 'py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200';
      document.getElementById('qiExistWrap').classList.add('hidden');
      document.getElementById('qiNewWrap').classList.remove('hidden');
      cardBox.classList.add('hidden');
      useCardCb.checked = false;
      deductWrap.classList.add('hidden');
      recalc();
      document.getElementById('qiNewName').focus();
    };

    const pSearch = document.getElementById('qiProdSearch');
    const pList = document.getElementById('qiProdList');
    const subCatRow = document.getElementById('qiSubCatRow');
    const daysPresetWrap = document.getElementById('qiDaysPresetWrap');
    const cartBox = document.getElementById('qiCartBox');
    const usdWrap = document.getElementById('qiQuickUsdWrap');
    const usdLbl = document.getElementById('qiQuickUsdLbl');
    const usdInfo = document.getElementById('qiUsdLbpInfo');
    const allP = STATE?.products || [];
    let qCat = 'ushare';
    let qSubCat = '';
    const isUsh = p => /ushare|يوشير|يوشر|1323/i.test((p.name || '') + ' ' + (p.specs || '') + ' ' + (p.category || ''));
    const isAlfa = p => /alfa|ألفا|الفا/i.test((p.name || '') + ' ' + (p.specs || '') + ' ' + (p.category || '')) && !isUsh(p);
    const isHardware = p => /laptop|لابتوب|screen|شاشة|touchscreen|touchpad|touch\s*(?:bar|id|control|panel)|earbuds|airpods|headset|سماعة|watch|ساعة|mouse|keyboard|case|cover|charger|شاحن|كابل|cable/i.test((p.name || '') + ' ' + (p.specs || '') + ' ' + (p.category || ''));
    const isTouch = p => !isUsh(p) && !isHardware(p) && (p.category === 'تشريجات إنترنت' || /\bmtc\b|\btouch\b(?![\s-]*(?:screen|pad|bar|id|control|panel))|تاتش/i.test((p.name || '') + ' ' + (p.specs || ''))) && /\bmtc\b|\btouch\b|تاتش/i.test((p.name || '') + ' ' + (p.specs || ''));
    const classifySub = (p) => {
      const txt = ((p.name || '') + ' ' + (p.specs || '')).toLowerCase();
      if (/gift|جيفت|جفت|هدية/i.test(txt)) return 'gift';
      if (/تشريج\s*\d+\s*يوم|\d+\s*(يوم|أيام|ايام|days?)|صلاحية|validity|سنوي|سنة|شهري|شهر|أسبوع|اسبوع/i.test(txt)) return 'days';
      if (/\bgo\b|جو|gb|mb|جيجا|ميغا|داتا|booster|نت|إنترنت|انترنت/i.test(txt)) return 'go';
      if (/دولار|\$|وحدات|units|تشريج/i.test(txt)) return 'dollars';
      return 'other';
    };

    const syncCartUI = () => {
      window.__v94InvoiceItems = cart.map(x => ({ productId: x.id || '', id: x.id || '', name: x.name, price: Number(x.price) || 0, qty: Number(x.qty) || 1, costPrice: Number(x.costPrice) || 0, cashback: Number(x.cashback) || 0 }));
      if (!cart.length) {
        cartBox.classList.add('hidden');
        cartBox.innerHTML = '';
        return;
      }
      const tot = cart.reduce((s, x) => s + (Number(x.price) || 0) * (Number(x.qty) || 1), 0);
      const totCb = cart.reduce((s, x) => s + (Number(x.cashback) || 0) * (Number(x.qty) || 1), 0);
      amtIn.value = tot > 0 ? Number(tot.toFixed(2)) : '';
      ttlIn.value = cart.map(x => (x.qty > 1 ? x.name + ' ×' + x.qty : x.name)).join(' + ');
      if (totCb > 0) {
        modeSel.value = 'fixed';
        pctIn.classList.add('hidden');
        fixIn.classList.remove('hidden');
        fixIn.value = Number(totCb.toFixed(2));
      }
      recalc();
      cartBox.classList.remove('hidden');
      cartBox.innerHTML = `
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-xs font-black text-slate-900">🛒 بنود الفاتورة المختارة (${cart.length})</span>
          <span class="text-xs font-black text-emerald-700 font-num">المجموع: $${tot.toFixed(2)}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${cart.map((x, idx) => `
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-950">
              <span>${esc(x.name)}</span>
              <span class="font-num text-blue-700">($${(Number(x.price) * Number(x.qty)).toFixed(2)})</span>
              <button type="button" data-qic-dec="${idx}" class="w-4 h-4 rounded bg-white border border-blue-200 font-black leading-none">-</button>
              <span class="font-num font-black">${x.qty}</span>
              <button type="button" data-qic-inc="${idx}" class="w-4 h-4 rounded bg-white border border-blue-200 font-black leading-none">+</button>
              <button type="button" data-qic-rm="${idx}" class="text-rose-600 font-black mr-0.5">×</button>
            </div>
          `).join('')}
        </div>
      `;
      cartBox.querySelectorAll('[data-qic-inc]').forEach(b => b.onclick = () => { cart[Number(b.dataset.qicInc)].qty += 1; syncCartUI(); });
      cartBox.querySelectorAll('[data-qic-dec]').forEach(b => b.onclick = () => { const i = Number(b.dataset.qicDec); if (cart[i].qty > 1) cart[i].qty -= 1; else cart.splice(i, 1); syncCartUI(); });
      cartBox.querySelectorAll('[data-qic-rm]').forEach(b => b.onclick = () => { cart.splice(Number(b.dataset.qicRm), 1); syncCartUI(); });
    };

    const addToCart = (item) => {
      const tPhone = (document.getElementById('qiTargetPhone')?.value || '').trim();
      const finalName = item.name + (tPhone ? ' [للرقم ' + tPhone + ']' : '');
      const isDaysItem = /تشريج\s*\d+\s*يوم|\d+\s*(يوم|أيام|ايام|days?)|صلاحية|سنوي|سنة|شهري|شهر|أسبوع|اسبوع/i.test(item.name) && !/ushare|يوشير|1323/i.test(item.name);
      const ex = cart.find(x => x.name === finalName && Math.abs(Number(x.price) - Number(item.price)) < 0.001);
      if (ex) ex.qty += 1;
      else cart.push({ id: item.id || '', name: finalName, price: Number(item.price) || 0, qty: 1, costPrice: Number(item.costPrice) || 0, cashback: Number(item.cashback) || 0 });
      syncCartUI();
      const isYearlyItem = /سنوي|سنة|365/i.test(item.name);
      if (isDaysItem && daysPresetWrap) {
        daysPresetWrap.classList.remove('hidden');
        daysPresetWrap.classList.add('flex');
        const yLbp = Number(STATE?.settings?.yearlyTransferLbp || localStorage.getItem('rinawi_yearly_transfer_lbp') || 1000000);
        const yCostLbp = Number(STATE?.settings?.yearlyTransferCostLbp ?? localStorage.getItem('rinawi_yearly_transfer_cost_lbp') ?? 850000);
        const yUsd = Number((yLbp / getLbpRate()).toFixed(2));
        const yCostUsd = Number((yCostLbp / getLbpRate()).toFixed(2));
        const transPrice = isYearlyItem ? yUsd : 2.2;
        const transCost = isYearlyItem ? yCostUsd : Number(item.costPrice || 0);
        const transLabel = isYearlyItem
          ? `${yUsd}$ (${yLbp.toLocaleString('en-US')} ل.ل — تحويل دولارات سنة)`
          : '2.2$ (تحويل دولارات)';
        daysPresetWrap.innerHTML = `
          <span class="font-black text-amber-900">تعديل سعر ${isYearlyItem ? 'السنة' : 'الأيام'} لآخر بند:</span>
          <button type="button" data-dp="${transPrice}" data-dc="${transCost}" class="qi-dp-btn px-2 py-0.5 rounded-lg bg-white border border-amber-400 font-black text-amber-900">${transLabel}</button>
          <button type="button" data-dp="${Number(item.price) || 6}" data-dc="${Number(item.costPrice) || 0}" class="qi-dp-btn px-2 py-0.5 rounded-lg bg-white border border-amber-400 font-black text-amber-900">${Number(item.price) || 6}$ (كارت كامل)</button>
        `;
        daysPresetWrap.querySelectorAll('.qi-dp-btn').forEach(pb => pb.onclick = () => {
          if (cart.length) {
            cart[cart.length - 1].price = Number(pb.dataset.dp) || 0;
            cart[cart.length - 1].costPrice = Number(pb.dataset.dc) || 0;
            syncCartUI();
          }
        });
      } else if (daysPresetWrap) {
        daysPresetWrap.classList.add('hidden');
        daysPresetWrap.classList.remove('flex');
      }
    };

    const loadUsdRates = () => {
      try {
        const s = JSON.parse(localStorage.getItem('rinawi_telecom_usd_lbp') || '{}');
        return { r1: Number(s.r1) || 120000, r2: Number(s.r2) || 220000, r3: Number(s.r3) || 330000 };
      } catch { return { r1: 120000, r2: 220000, r3: 330000 }; }
    };
    const r1In = document.getElementById('qiR1');
    const r2In = document.getElementById('qiR2');
    const r3In = document.getElementById('qiR3');
    const initR = loadUsdRates();
    if (r1In) r1In.value = Math.round(initR.r1 / 1000);
    if (r2In) r2In.value = Math.round(initR.r2 / 1000);
    if (r3In) r3In.value = Math.round(initR.r3 / 1000);
    const saveUsdRates = () => {
      const r1 = Math.max(1000, (parseDec(r1In?.value) || 120) * 1000);
      const r2 = Math.max(1000, (parseDec(r2In?.value) || 220) * 1000);
      const r3 = Math.max(1000, (parseDec(r3In?.value) || 330) * 1000);
      try { localStorage.setItem('rinawi_telecom_usd_lbp', JSON.stringify({ r1, r2, r3 })); } catch {}
      return { r1, r2, r3 };
    };
    [r1In, r2In, r3In].forEach(el => el?.addEventListener('input', saveUsdRates));
    document.getElementById('qiUsdEditRatesBtn')?.addEventListener('click', () => {
      document.getElementById('qiUsdRatesEdit')?.classList.toggle('hidden');
    });

    const calcTelecomLbp = (dollars) => {
      const { r1, r2, r3 } = saveUsdRates();
      const whole = Math.floor(dollars);
      const frac = dollars - whole;
      const threes = Math.floor(whole / 3);
      const rem = whole % 3;
      let totalLbp = threes * r3 + (rem === 1 ? r1 : rem === 2 ? r2 : 0) + Math.round(frac * r1);
      const parts = [];
      for (let i = 0; i < threes; i++) parts.push('3$');
      if (rem === 1) parts.push('1$');
      if (rem === 2) parts.push('2$');
      if (frac > 0) parts.push(frac.toFixed(2).replace(/\.?0+$/, '') + '$');
      return { totalLbp, splitText: parts.join(' + ') };
    };

    const renderProdList = () => {
      if (!pList) return;
      const pq = (pSearch?.value || '').trim().toLowerCase();
      let baseList = allP.filter(p => {
        if (qCat === 'ushare') return isUsh(p);
        if (qCat === 'alfa') return isAlfa(p);
        if (qCat === 'touch') return isTouch(p);
        return !isUsh(p) && !isAlfa(p) && !isTouch(p);
      });
      if (qCat === 'alfa' || qCat === 'touch') {
        const subDefs = [
          { id: 'dollars', label: '💵 دولارات' },
          { id: 'gift', label: '🎁 جيفت' },
          { id: 'go', label: '🌐 جو / نت' },
          { id: 'days', label: '📅 أيام / شهري / سنوي' },
          { id: 'other', label: '📦 أخرى' }
        ].filter(sd => baseList.some(i => classifySub(i) === sd.id));
        if (subDefs.length) {
          if (!qSubCat || !subDefs.some(d => d.id === qSubCat)) qSubCat = subDefs[0].id;
          subCatRow.className = 'flex flex-wrap gap-1.5';
          subCatRow.innerHTML = subDefs.map(sd => `<button type="button" data-qsub="${sd.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${qSubCat === sd.id ? 'bg-blue-800 text-white border-blue-800' : 'bg-white text-slate-700 border-slate-300'}">${sd.label}</button>`).join('');
          subCatRow.querySelectorAll('[data-qsub]').forEach(sb => sb.onclick = () => { qSubCat = sb.dataset.qsub; updateCatTabs(); });
          baseList = baseList.filter(i => classifySub(i) === qSubCat);
        } else {
          subCatRow.className = 'hidden';
        }
      } else {
        subCatRow.className = 'hidden';
      }
      if ((qCat === 'alfa' || qCat === 'touch') && qSubCat === 'dollars' && !pq) {
        pList.innerHTML = '';
        pList.classList.add('hidden');
        return;
      }
      pList.classList.remove('hidden');
      let list = baseList;
      if (pq) list = list.filter(p => (p.name || '').toLowerCase().includes(pq) || (p.category || '').toLowerCase().includes(pq) || (p.specs || '').toLowerCase().includes(pq));
      if (!list.length) {
        pList.innerHTML = '<div class="col-span-full text-center text-slate-400 py-3 text-[11px] font-bold">لا توجد خدمات مطابقة في هذا القسم</div>';
        return;
      }
      pList.innerHTML = list.slice(0, 60).map(p => {
        const cb = Number(p.cashback) || 0;
        return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 shadow-sm">
          <div class="min-w-0">
            <div class="font-extrabold text-slate-900 truncate text-[12px]">${esc(p.name)}</div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="font-num font-black text-blue-700 text-[12px]">$${(Number(p.price) || 0).toFixed(2)}</span>
              ${cb > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black">+$${cb}</span>` : ''}
            </div>
          </div>
          <button type="button" data-pid="${esc(p.id)}" class="qi-add-btn shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black">+ إضافة</button>
        </div>`;
      }).join('');
      pList.querySelectorAll('.qi-add-btn').forEach(btn => {
        btn.onclick = () => {
          const p = allP.find(x => x.id === btn.dataset.pid);
          if (!p) return;
          if (usdInfo) usdInfo.classList.add('hidden');
          addToCart({ id: p.id, name: p.name, price: Number(p.price) || 0, costPrice: Number(p.costPrice) || 0, cashback: Number(p.cashback) || 0 });
        };
      });
    };
    const updateCatTabs = () => {
      document.querySelectorAll('.qi-cat-btn').forEach(b => {
        const active = b.dataset.qcat === qCat;
        const colors = { ushare: 'bg-purple-600 text-white shadow-sm', alfa: 'bg-rose-600 text-white shadow-sm', touch: 'bg-sky-600 text-white shadow-sm', store: 'bg-slate-800 text-white shadow-sm' };
        b.className = 'qi-cat-btn py-2 px-1 rounded-lg font-black ' + (active ? colors[b.dataset.qcat] : 'bg-transparent text-slate-700 hover:bg-slate-100');
      });
      renderProdList();
      if (usdWrap) {
        const showUsd = (qCat === 'alfa' || qCat === 'touch') && qSubCat === 'dollars';
        usdWrap.classList.toggle('hidden', !showUsd);
        if (usdInfo) usdInfo.classList.add('hidden');
        if (showUsd && usdLbl) usdLbl.textContent = qCat === 'alfa' ? '🔴 تعبئة دولارات ألفا (اضغط لإضافة للفاتورة):' : '🔵 تعبئة دولارات تاتش (اضغط لإضافة للفاتورة):';
      }
    };
    document.querySelectorAll('.qi-cat-btn').forEach(b => {
      b.onclick = () => { qCat = b.dataset.qcat; qSubCat = ''; updateCatTabs(); };
    });
    const applyQuickUsd = (val) => {
      const v = parseDec(val);
      if (v <= 0) return;
      const provName = qCat === 'alfa' ? 'ألفا' : 'تاتش';
      const lbpRate = Number(STATE?.settings?.lbpRate) || 90000;
      const { totalLbp, splitText } = calcTelecomLbp(v);
      const usdPrice = Number((totalLbp / lbpRate).toFixed(2));
      addToCart({ id: '', name: `تعبئة رصيد ${provName} $${v}`, price: usdPrice, cashback: 0 });
      if (usdInfo) {
        usdInfo.textContent = `💰 تمت إضافة $${v} ${provName} (${splitText} = ${totalLbp.toLocaleString('en-US')} ل.ل ≈ $${usdPrice})`;
        usdInfo.classList.remove('hidden');
      }
    };
    document.querySelectorAll('.qi-usd-btn').forEach(b => {
      b.onclick = () => applyQuickUsd(b.dataset.qusd);
    });
    document.getElementById('qiCustomUsdGo')?.addEventListener('click', () => applyQuickUsd(document.getElementById('qiCustomUsd')?.value));
    if (pSearch) pSearch.oninput = renderProdList;
    updateCatTabs();
    searchIn.oninput = () => {
      const q = searchIn.value.trim().toLowerCase();
      const filtered = custs.filter(c => !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q) || (c.id || '').toLowerCase().includes(q));
      sel.innerHTML = filtered.length
        ? filtered.map(c => `<option value="${esc(c.phone)}">${esc(c.name)} (${/^00\d{6}$/.test(c.phone) ? 'بدون رقم' : esc(c.phone)} • ${esc(c.id || '')}) — $${Number(c.balance || 0).toFixed(2)}</option>`).join('')
        : '<option value="">لا توجد نتائج مطابقة</option>';
      recalc();
    };
    sel.onchange = recalc;
    modeSel.onchange = () => {
      pctIn.classList.toggle('hidden', modeSel.value === 'fixed');
      fixIn.classList.toggle('hidden', modeSel.value !== 'fixed');
      recalc();
    };
    useCardCb.onchange = () => { deductWrap.classList.toggle('hidden', !useCardCb.checked); recalc(); };
    document.getElementById('qiDeductMax').onclick = () => {
      const c = getCurCust();
      const bal = c ? (Number(c.balance) || 0) : 0;
      const amt = parseDec(amtIn.value);
      deductIn.value = (amt > 0 ? Math.min(bal, amt) : bal).toFixed(2);
      recalc();
    };
    [pctIn, fixIn, amtIn, deductIn].forEach(el => el.oninput = recalc);
    recalc();

    document.getElementById('qiPayCashBtn')?.addEventListener('click', () => {
      qiPayMode = 'cash';
      document.getElementById('qiPayCashBtn').className = 'px-3 py-1 rounded-lg text-[11px] font-black bg-blue-600 text-white';
      document.getElementById('qiPayDebtBtn').className = 'px-3 py-1 rounded-lg text-[11px] font-black bg-white border border-amber-300 text-amber-900';
      debtPayBox?.classList.add('hidden');
    });
    document.getElementById('qiPayDebtBtn')?.addEventListener('click', () => {
      qiPayMode = 'debt';
      document.getElementById('qiPayDebtBtn').className = 'px-3 py-1 rounded-lg text-[11px] font-black bg-amber-500 text-white';
      document.getElementById('qiPayCashBtn').className = 'px-3 py-1 rounded-lg text-[11px] font-black bg-white border border-slate-300 text-slate-700';
      debtPayBox?.classList.remove('hidden');
      updateDebtRem();
    });
    let qiDebtPaidCur = 'USD', qiDebtPaidLbpVal = 0;
    debtPaidUsdIn?.addEventListener('input', () => {
      qiDebtPaidCur = 'USD';
      qiDebtPaidLbpVal = 0;
      const u = Math.max(0, parseDec(debtPaidUsdIn.value));
      if (debtPaidLbpIn) debtPaidLbpIn.value = u > 0 ? Math.round(u * getLbpRate()) : '';
      updateDebtRem();
    });
    debtPaidLbpIn?.addEventListener('input', () => {
      const l = Math.max(0, parseDec(debtPaidLbpIn.value));
      qiDebtPaidCur = l > 0 ? 'LBP' : 'USD';
      qiDebtPaidLbpVal = l;
      if (debtPaidUsdIn) debtPaidUsdIn.value = l > 0 ? (l / getLbpRate()).toFixed(2) : '';
      updateDebtRem();
    });

    const submitAsDebt = async () => {
      const amount = parseDec(amtIn.value);
      if (amount <= 0) return toast('أدخل قيمة الفاتورة', 'error');
      const paidNow = Math.min(amount, Math.max(0, parseDec(debtPaidUsdIn?.value)));
      const title = ttlIn.value.trim() || 'فاتورة مشتريات';
      let customerPhone = '', customerName = '';
      if (custMode === 'new') {
        customerName = document.getElementById('qiNewName').value.trim();
        customerPhone = document.getElementById('qiNewPhone').value.trim();
        if (!customerName) return toast('أدخل اسم الزبون الجديد', 'error');
      } else {
        if (!sel.value) return toast('اختر الزبون أولاً', 'error');
        const c = getCurCust();
        customerPhone = sel.value;
        customerName = c ? c.name : sel.value;
      }
      try {
        await api('/api/admin/debts', 'POST', {
          customerPhone,
          customerName,
          title,
          totalAmount: Number(amount.toFixed(2)),
          paidAmount: Number(paidNow.toFixed(2)),
          paidCurrency: qiDebtPaidCur,
          paidLbp: qiDebtPaidLbpVal,
          lbpRate: getLbpRate(),
          type: 'debt',
          items: cart.length ? cart : undefined
        });
        window.__v94InvoiceItems = [];
        toast(paidNow > 0 ? `📒 تم تسجيل الدين (مدفوع $${paidNow.toFixed(2)} والباقي $${(amount - paidNow).toFixed(2)}) ✓` : '📒 تم تسجيل الفاتورة كدين بنجاح ✓');
        closeBox();
        triggerRefresh();
      } catch (e) { toast(e.message, 'error'); }
    };
    document.getElementById('qiDebtSubmitBtn').onclick = submitAsDebt;

    document.getElementById('v31QInvF').onsubmit = async (ev) => {
      ev.preventDefault();
      if (qiPayMode === 'debt') return submitAsDebt();
      const amount = parseDec(amtIn.value);
      if (amount <= 0) return toast('أدخل قيمة الفاتورة', 'error');
      const payload = {
        amount,
        mode: modeSel.value,
        percent: parseDec(pctIn.value),
        fixedCredit: parseDec(fixIn.value),
        title: ttlIn.value.trim(),
        items: cart.length ? cart : undefined
      };
      if (custMode === 'new') {
        const nm = document.getElementById('qiNewName').value.trim();
        if (!nm) return toast('أدخل اسم الزبون الجديد', 'error');
        payload.createNewCustomer = true;
        payload.newCustomerName = nm;
        payload.phone = document.getElementById('qiNewPhone').value.trim();
      } else {
        if (!sel.value) return toast('اختر الزبون أولاً', 'error');
        payload.phone = sel.value;
        if (useCardCb.checked) payload.deductFromCard = parseDec(deductIn.value);
      }
      try {
        const res = await api('/api/admin/invoices', 'POST', payload);
        window.__v94InvoiceItems = [];
        const targetPhone = payload.phone || '';
        if (document.getElementById('qiSt').checked && targetPhone && !payload.createNewCustomer) {
          await api('/api/admin/customers/' + encodeURIComponent(targetPhone) + '/stamp', 'POST', { delta: 1 }).catch(() => {});
        }
        toast('تم تسجيل الفاتورة بنجاح ✓' + (res.credit > 0 ? ' (+$' + Number(res.credit).toFixed(2) + ' كاش باك)' : ''));
        closeBox();
        triggerRefresh();
      } catch (e) { toast(e.message, 'error'); }
    };
  }

  function applyStaffMode() {
    if (STATE?.role !== 'staff') return;
    document.querySelectorAll('[data-tab="analytics"],[data-tab="settings"]').forEach(el => el.style.display = 'none');
  }

  async function openQuickCounter(rawCode) {
    await ensureState(true);
    const phone = String(rawCode || '').replace(/^RINAWI:/i, '').replace(/[^\d]/g, '');
    const cust = (STATE?.customers || []).find(c => c.phone === phone || c.phone.endsWith(phone));
    if (!cust) return toast('\u0644\u0645 \u064a\u062a\u0645 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 \u0632\u0628\u0648\u0646: ' + phone, 'error');
    const target = Number(STATE?.settings?.stamps?.target) || 5;
    const stamps = Number(cust.stamps) || 0;
    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-1">\u26a1 \u0627\u0644\u0643\u0627\u0648\u0646\u062a\u0631 \u0627\u0644\u0633\u0631\u064a\u0639 \u2014 ${esc(cust.name)}</h3>
      <p class="text-xs text-slate-500 mb-3">${esc(cust.phone)} \u2022 \u0627\u0644\u0631\u0635\u064a\u062f: <b class="text-emerald-700">$${Number(cust.balance || 0).toFixed(2)}</b> \u2022 \u0627\u0644\u0623\u062e\u062a\u0627\u0645: <b>${stamps}/${target}</b></p>
      <div class="grid grid-cols-2 gap-2 mb-3">
        <button type="button" id="qcAddSt" class="py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black">\u2b50 +1 \u062e\u062a\u0645 \u0627\u0644\u0622\u0646</button>
        <button type="button" id="qcRedSt" class="py-2.5 rounded-xl ${stamps >= target ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-400'} text-xs font-black">\ud83c\udf81 \u0635\u0631\u0641 \u0647\u062f\u064a\u0629 \u0627\u0644\u0623\u062e\u062a\u0627\u0645</button>
      </div>
      <form id="qcInvF" class="space-y-2 bg-slate-50 p-3 rounded-2xl border">
        <input id="qcAmt" type="text" inputmode="decimal" required placeholder="\u0645\u0628\u0644\u063a \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629 $" class="w-full bg-white border rounded-xl px-3 py-2 text-xs font-black" />
        <input id="qcCost" type="text" inputmode="decimal" placeholder="\u0631\u0623\u0633 \u0627\u0644\u0645\u0627\u0644 / \u0627\u0644\u062a\u0643\u0644\u0641\u0629 $ (\u0644\u062d\u0633\u0627\u0628 \u0627\u0644\u0631\u0628\u062d)" class="w-full bg-white border rounded-xl px-3 py-2 text-xs" />
        <input id="qcTtl" type="text" placeholder="\u0627\u0644\u0648\u0635\u0641" class="w-full bg-white border rounded-xl px-3 py-2 text-xs" />
        <button type="submit" class="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-black">\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629 \u2713</button>
      </form>
    `);
    document.getElementById('qcAddSt').onclick = async () => { try { await api('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { delta: 1 }); toast('\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 +1 \u062e\u062a\u0645 \u2b50'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
    document.getElementById('qcRedSt').onclick = async () => { if (stamps < target) return toast('\u0627\u0644\u0623\u062e\u062a\u0627\u0645 \u0644\u0645 \u062a\u0643\u062a\u0645\u0644', 'error'); try { await api('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { redeem: true }); toast('\u062a\u0645 \u0635\u0631\u0641 \u0627\u0644\u0647\u062f\u064a\u0629 \ud83c\udf81'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
    document.getElementById('qcInvF').onsubmit = async (ev) => { ev.preventDefault(); const amount = parseDec(document.getElementById('qcAmt').value); if (amount <= 0) return; const costPrice = Math.max(0, parseDec(document.getElementById('qcCost')?.value)); try { await api('/api/admin/invoices', 'POST', { phone: cust.phone, amount, costPrice: Number(costPrice.toFixed(2)), title: document.getElementById('qcTtl').value.trim() }); toast('\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629 \u2713'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
  }

  async function openScanner() {
    let stream = null, active = true;
    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-2">\ud83d\udcf7 \u0645\u0633\u062d \u0643\u0627\u0631\u062a \u0627\u0644\u0632\u0628\u0648\u0646 (QR)</h3>
      <video id="v30Vid" autoplay playsinline class="w-full h-52 bg-slate-900 rounded-2xl object-cover mb-2"></video>
      <div class="flex gap-2">
        <input id="v30ManPh" type="text" placeholder="\u0623\u0648 \u0623\u062f\u062e\u0644 \u0631\u0642\u0645 \u0627\u0644\u0632\u0628\u0648\u0646..." class="flex-1 bg-slate-50 border rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="button" id="v30ManGo" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black">\u0641\u062a\u062d</button>
      </div>
    `);
    const stop = () => { active = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
    document.getElementById('v30ManGo').onclick = () => { stop(); openQuickCounter(document.getElementById('v30ManPh').value); };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = document.getElementById('v30Vid'); if (v) v.srcObject = stream;
      if ('BarcodeDetector' in window) {
        const det = new BarcodeDetector({ formats: ['qr_code'] });
        const tick = async () => { if (!active || !document.getElementById('v30Vid')) return stop(); try { const cs = await det.detect(v); if (cs.length && cs[0].rawValue) { stop(); return openQuickCounter(cs[0].rawValue); } } catch {} setTimeout(tick, 350); };
        tick();
      }
    } catch {}
  }

  async function openSegments() {
    await ensureState(true);
    const custs = STATE?.customers || [], txs = STATE?.transactions || [];
    const minRed = Number(STATE?.settings?.loyalty?.minRedeemUsd) || 10;
    const now = Date.now(), m = new Date().toISOString().slice(5, 7), by = {};
    txs.forEach(t => { if (!t.customerPhone) return; if (!by[t.customerPhone]) by[t.customerPhone] = { c: 0, l: '' }; if ((Number(t.invoiceAmount) || 0) > 0) by[t.customerPhone].c++; if (t.date && t.date > by[t.customerPhone].l) by[t.customerPhone].l = t.date; });
    const segs = {
      new: custs.filter(c => c.joinedAt && ((now - new Date(c.joinedAt + 'T00:00:00Z').getTime()) / 86400000) <= 14),
      repeat: custs.filter(c => (by[c.phone]?.c || 0) >= 2),
      near: custs.filter(c => (Number(c.balance) || 0) >= Math.max(1, minRed - 3) && (Number(c.balance) || 0) < minRed),
      absent: custs.filter(c => { const d = by[c.phone]?.l || c.joinedAt; return d && ((now - new Date(d + 'T00:00:00Z').getTime()) / 86400000) >= 30; }),
      bday: custs.filter(c => c.birthday && String(c.birthday).slice(5, 7) === m),
    };
    const lbls = { new: '\u2728 \u062c\u062f\u0627\u062f', repeat: '\ud83d\udd04 \u0645\u062a\u0643\u0631\u0631\u064a\u0646', near: '\ud83c\udfaf \u0642\u0631\u0651\u0628\u0648\u0627 \u0644\u0644\u0647\u062f\u064a\u0629', absent: '\u23f0 \u063a\u0627\u064a\u0628\u064a\u0646 +30', bday: '\ud83c\udf82 \u0623\u0639\u064a\u0627\u062f \u0627\u0644\u0634\u0647\u0631' };
    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-2">\ud83d\udc65 \u0634\u0631\u0627\u0626\u062d \u0627\u0644\u0632\u0628\u0627\u0626\u0646 + \u062d\u0645\u0644\u0629 \u0633\u0631\u064a\u0639\u0629</h3>
      <div class="grid grid-cols-3 gap-1.5 mb-3 text-xs">${Object.keys(segs).map(k => `<button type="button" data-sg="${k}" class="v30-sg p-2 rounded-xl bg-slate-50 border font-black">${lbls[k]}<span class="block text-indigo-700">${segs[k].length}</span></button>`).join('')}</div>
      <form id="v30SgF" class="space-y-2 bg-indigo-50/60 p-3 rounded-2xl">
        <input type="hidden" id="v30SgK" value="absent" />
        <p id="v30SgL" class="text-xs font-black text-indigo-900">${lbls.absent} (${segs.absent.length})</p>
        <input id="v30SgT" required placeholder="\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0634\u0639\u0627\u0631" class="w-full bg-white border rounded-xl px-3 py-2 text-xs font-bold" />
        <textarea id="v30SgB" rows="2" required class="w-full bg-white border rounded-xl px-3 py-2 text-xs">\u0623\u0647\u0644\u0627\u064b {name}! \u0634\u0631\u0651\u0641\u0646\u0627 \u0627\u0644\u064a\u0648\u0645 \u0641\u064a Rinawi Tech.</textarea>
        <button type="submit" class="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-black">\ud83d\udce2 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u062d\u0645\u0644\u0629</button>
      </form>
    `);
    document.querySelectorAll('.v30-sg').forEach(b => b.onclick = () => { const k = b.dataset.sg; document.getElementById('v30SgK').value = k; document.getElementById('v30SgL').textContent = lbls[k] + ' (' + segs[k].length + ')'; });
    document.getElementById('v30SgF').onsubmit = async (ev) => { ev.preventDefault(); const phs = (segs[document.getElementById('v30SgK').value] || []).map(c => c.phone); if (!phs.length) return toast('\u0644\u0627 \u064a\u0648\u062c\u062f \u0632\u0628\u0627\u0626\u0646', 'error'); const r = await api('/api/admin/notifications/segment', 'POST', { phones: phs, title: document.getElementById('v30SgT').value, body: document.getElementById('v30SgB').value }); toast('\u062a\u0645 \u0627\u0644\u0625\u0631\u0633\u0627\u0644 \u0625\u0644\u0649 ' + r.sent + ' \u0632\u0628\u0648\u0646 \u2713'); closeBox(); };
  }

  async function openStand() {
    await ensureState();
    const s = STATE?.settings || {};
    const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(getSiteUrl());
    openBox(`
      <div class="text-center space-y-3 p-4 rounded-3xl bg-gradient-to-b from-slate-900 to-blue-950 text-white">
        <div class="text-xs font-bold text-sky-300">RINAWI TECH VIP</div>
        <h3 class="font-black text-lg">\u0627\u0645\u0633\u062d \u0627\u0644\u0643\u0648\u062f \u0623\u0648 \u0642\u0631\u0651\u0628 \u0645\u0648\u0628\u0627\u064a\u0644\u0643 \ud83d\udcf1</h3>
        <div class="bg-white p-3 rounded-2xl inline-block"><img src="${qr}" class="w-44 h-44" /></div>
        <div class="text-xs text-sky-200">Whish: <b>${esc(s.whishNumber || '76426252')}</b> \u2022 WhatsApp: <b>${esc(s.whatsappNumber || '96171906604')}</b></div>
      </div>
      <div class="flex gap-2 mt-3">
        <button type="button" onclick="window.print()" class="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black">\ud83d\udda8\ufe0f \u0637\u0628\u0627\u0639\u0629</button>
        <button type="button" id="v30CopyNfc" class="flex-1 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-black">\ud83d\udce1 \u0646\u0633\u062e \u0631\u0627\u0628\u0637 NFC</button>
      </div>
    `);
    document.getElementById('v30CopyNfc').onclick = () => { navigator.clipboard.writeText(getSiteUrl()); toast('تم نسخ رابط NFC ✓'); };
  }

  async function openContent() {
    await ensureState(true);
    const revs = STATE?.reviews || [], bnds = STATE?.bundles || [], gal = STATE?.gallery || [];
    openBox(`
      <div class="space-y-3 max-h-[75vh] overflow-y-auto text-xs">
        <h4 class="font-black text-sm">\u2b50 \u0627\u0644\u062a\u0642\u064a\u064a\u0645\u0627\u062a (${revs.length})</h4>
        <div class="space-y-1">${revs.length ? revs.map(r => `<div class="flex justify-between gap-2 p-2 rounded-xl bg-slate-50 border"><span><b>${esc(r.customerName)}</b> (${'\u2605'.repeat(r.rating)}) ${esc(r.comment)}</span><button type="button" data-rok="${esc(r.id)}" data-v="${r.approved ? '0' : '1'}" class="v30-rok px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">${r.approved ? '\u0645\u0646\u0634\u0648\u0631 \u2713' : '\u0645\u0648\u0627\u0641\u0642\u0629'}</button></div>`).join('') : '<p class="text-slate-400">\u0644\u0627 \u062a\u0648\u062c\u062f \u062a\u0642\u064a\u064a\u0645\u0627\u062a</p>'}</div>
        <h4 class="font-black text-sm pt-2 border-t">\ud83c\udf81 \u0628\u0627\u0642\u0627\u062a \u0627\u0644\u062a\u0648\u0641\u064a\u0631 (${bnds.length})</h4>
        <form id="v30BndF" class="grid grid-cols-2 gap-1.5">
          <input id="bN" required placeholder="\u0627\u0633\u0645 \u0627\u0644\u0628\u0627\u0642\u0629" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
          <input id="bI" required placeholder="\u0627\u0644\u0645\u062d\u062a\u0648\u064a\u0627\u062a" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
          <input id="bP" required placeholder="\u0627\u0644\u0633\u0639\u0631 $" class="border rounded-xl px-2.5 py-1.5" />
          <input id="bO" placeholder="\u0642\u0628\u0644 \u0627\u0644\u062e\u0635\u0645 $" class="border rounded-xl px-2.5 py-1.5" />
          <button type="submit" class="col-span-2 py-1.5 rounded-xl bg-blue-600 text-white font-black">+ \u0625\u0636\u0627\u0641\u0629 \u0628\u0627\u0642\u0629</button>
        </form>
        <h4 class="font-black text-sm pt-2 border-t">\ud83d\udcf8 \u0645\u0639\u0631\u0636 \u0627\u0644\u0635\u064a\u0627\u0646\u0629 (${gal.length})</h4>
        <form id="v30GalF" class="space-y-1.5">
          <input id="gT" required placeholder="\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0639\u0645\u0644" class="w-full border rounded-xl px-2.5 py-1.5" />
          <input id="gF" type="file" accept="image/*" required class="w-full text-[11px]" />
          <button type="submit" class="w-full py-1.5 rounded-xl bg-emerald-600 text-white font-black">+ \u0631\u0641\u0639 \u0635\u0648\u0631\u0629</button>
        </form>
      </div>
    `);
    document.querySelectorAll('.v30-rok').forEach(b => b.onclick = async () => { await api('/api/admin/reviews/' + encodeURIComponent(b.dataset.rok), 'PATCH', { approved: b.dataset.v === '1' }); openContent(); });
    document.getElementById('v30BndF').onsubmit = async (ev) => { ev.preventDefault(); await api('/api/admin/bundles', 'POST', { name: document.getElementById('bN').value, itemsText: document.getElementById('bI').value, price: parseDec(document.getElementById('bP').value), oldPrice: parseDec(document.getElementById('bO').value) }); toast('\u062a\u0645\u062a \u0627\u0644\u0625\u0636\u0627\u0641\u0629 \u2713'); openContent(); };
    document.getElementById('v30GalF').onsubmit = async (ev) => { ev.preventDefault(); const f = document.getElementById('gF').files[0]; if (!f) return; const img = await new Promise(res => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); const sc = Math.min(1, 640 / im.width); c.width = im.width * sc; c.height = im.height * sc; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72)); }; im.src = r.result; }; r.readAsDataURL(f); }); await api('/api/admin/gallery', 'POST', { title: document.getElementById('gT').value, image: img }); toast('\u062a\u0645 \u0627\u0644\u0631\u0641\u0639 \u2713'); openContent(); };
  }

  async function openSettings() {
    await ensureState(true);
    const s = STATE?.settings || {}, st = s.stamps || { target: 5, rewardText: '' }, loc = s.location || {}, staff = s.staffPins || [];
    openBox(`
      <form id="v30CfgF" class="space-y-3 text-xs max-h-[75vh] overflow-y-auto">
        <h3 class="font-black text-base">\u2699\ufe0f \u0627\u0644\u0623\u062e\u062a\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0642\u0639 \u0648\u0627\u0644\u0643\u0627\u0634\u064a\u0631</h3>
        <div class="grid grid-cols-3 gap-2"><input id="cStT" type="number" value="${st.target || 5}" class="border rounded-xl px-2 py-1.5 font-bold" /><input id="cStR" value="${esc(st.rewardText || '')}" placeholder="\u0647\u062f\u064a\u0629 \u0627\u0644\u0623\u062e\u062a\u0627\u0645" class="col-span-2 border rounded-xl px-2 py-1.5" /></div>
        <div class="bg-blue-50/60 p-3 rounded-2xl space-y-2">
          <div class="flex justify-between items-center"><b>\ud83d\udccd \u0645\u0648\u0642\u0639 \u0627\u0644\u0645\u062d\u0644</b><button type="button" id="cGps" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold">\u062a\u062d\u062f\u064a\u062f \u0645\u0648\u0642\u0639\u064a \u0627\u0644\u0622\u0646</button></div>
          <label class="inline-flex items-center gap-1.5 font-bold"><input id="cLEn" type="checkbox" ${loc.enabled ? 'checked' : ''} /> \u062a\u0641\u0639\u064a\u0644 \u0627\u0644\u062a\u0631\u062d\u064a\u0628 \u0639\u0646\u062f \u0627\u0644\u0642\u0631\u0628</label>
          <div class="grid grid-cols-3 gap-1.5"><input id="cLat" value="${esc(loc.lat || '')}" placeholder="Lat" class="bg-white border rounded-xl px-2 py-1.5" /><input id="cLng" value="${esc(loc.lng || '')}" placeholder="Lng" class="bg-white border rounded-xl px-2 py-1.5" /><input id="cRad" type="number" value="${loc.radiusMeters || 500}" class="bg-white border rounded-xl px-2 py-1.5" /></div>
          <input id="cMap" value="${esc(loc.mapsUrl || '')}" placeholder="\u0631\u0627\u0628\u0637 Google Maps" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
          <input id="cMsg" value="${esc(loc.welcomeMsg || '')}" placeholder="\u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u062a\u0631\u062d\u064a\u0628" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
        </div>
        <div class="bg-emerald-50/70 border border-emerald-200 p-3 rounded-2xl space-y-1.5">
          <label class="block font-black text-emerald-900">💵 سعر صرف الدولار بالليرة اللبنانية (لواجهة الزبون):</label>
          <input id="cLbp" type="number" min="1000" step="500" value="${Number(s.lbpRate) || 90000}" class="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 font-black text-sm" />
        </div>
        <textarea id="cStf" rows="2" placeholder="أحمد:4455" class="w-full border rounded-xl px-2.5 py-1.5">${esc(staff.map(x => x.name + ':' + x.pin).join('\n'))}</textarea>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white font-black">حفظ ✓</button>
      </form>
    `);
    document.getElementById('cGps').onclick = () => navigator.geolocation.getCurrentPosition(p => { const la = p.coords.latitude.toFixed(6), ln = p.coords.longitude.toFixed(6); document.getElementById('cLat').value = la; document.getElementById('cLng').value = ln; if (!document.getElementById('cMap').value) document.getElementById('cMap').value = 'https://maps.google.com/?q=' + la + ',' + ln; toast('تم التقاط الموقع 📍'); }, () => toast('اسمح بالموقع في المتصفح', 'error'));
    document.getElementById('v30CfgF').onsubmit = async (ev) => {
      ev.preventDefault();
      const staffPins = document.getElementById('cStf').value.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const [name, pin] = l.split(/[:\-=]/).map(x => x.trim()); return (name && pin && pin.length >= 4) ? { name, pin, active: true } : null; }).filter(Boolean);
      const lbpRate = Math.max(1000, Math.round(Number(document.getElementById('cLbp')?.value) || 90000));
      await api('/api/admin/settings', 'PUT', { lbpRate, stamps: { enabled: true, target: Number(document.getElementById('cStT').value) || 5, rewardText: document.getElementById('cStR').value.trim() }, location: { enabled: document.getElementById('cLEn').checked, lat: document.getElementById('cLat').value.trim(), lng: document.getElementById('cLng').value.trim(), radiusMeters: Number(document.getElementById('cRad').value) || 500, mapsUrl: document.getElementById('cMap').value.trim(), welcomeMsg: document.getElementById('cMsg').value.trim() }, staffPins });
      toast('تم الحفظ ✓'); closeBox(); triggerRefresh();
    };
  }

  function populateSubSelect(catSel, subSel) {
    const subs = (getSubMap()[catSel.value]) || [];
    subSel.innerHTML = `<option value="">— قسم فرعي / ماركة (اختياري) —</option>${subs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}<option value="__ADD_NEW_SUB__">➕ إضافة قسم فرعي / ماركة جديدة...</option>`;
  }

  function tickUI() {
    const header = document.querySelector('header');
    if (!header) return;

    // 1) Top bar: ONLY مسح الكارت + تسجيل فاتورة
    if (!document.getElementById('v31TopBar') && header.parentElement) {
      const bar = document.createElement('div');
      bar.id = 'v31TopBar';
      bar.className = 'px-4 sm:px-6 pt-3 flex flex-wrap items-center gap-2';
      bar.innerHTML = `
        <button type="button" id="v31ScanTop" class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm">📷 مسح الكارت (QR)</button>
        <button type="button" id="v31InvTop" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm">🧾 تسجيل فاتورة</button>
      `;
      header.insertAdjacentElement('afterend', bar);
      document.getElementById('v31ScanTop').onclick = openScanner;
      document.getElementById('v31InvTop').onclick = openQuickInvoiceModal;
    }

    // 2) Settings tab ONLY: الموقع والأختام والكاشير + شرائح وحملات + ستاند QR + التقييمات والمعرض والباقات + الأقسام
    const main = document.querySelector('main');
    if (header.textContent.includes('الإعدادات') && main && !document.getElementById('v31SettingsTools')) {
      const card = document.createElement('div');
      card.id = 'v31SettingsTools';
      card.className = 'bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm mb-5';
      card.innerHTML = `
        <h3 class="font-black text-slate-900 text-sm mb-1">🛠️ أدوات الولاء والموقع والتسويق</h3>
        <p class="text-xs text-slate-500 mb-3">الموقع والأختام والكاشير، شرائح الزبائن، ستاند الـ QR، التقييمات والباقات، وإدارة الأقسام.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="v31SetLoc" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black">📍 الموقع والأختام والكاشير</button>
          <button type="button" id="v31SetSeg" class="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-black">👥 شرائح الزبائن وحملات</button>
          <button type="button" id="v31SetStnd" class="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-black">🖨️ ستاند الكاونتر (QR + NFC)</button>
          <button type="button" id="v31SetCnt" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black">⭐ التقييمات والمعرض والباقات</button>
          <button type="button" id="v31SetCats" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black">📁 الأقسام والأقسام الفرعية</button>
        </div>
      `;
      main.insertBefore(card, main.firstChild);
      document.getElementById('v31SetLoc').onclick = openSettings;
      document.getElementById('v31SetSeg').onclick = openSegments;
      document.getElementById('v31SetStnd').onclick = openStand;
      document.getElementById('v31SetCnt').onclick = openContent;
      document.getElementById('v31SetCats').onclick = openCatManagerModal;
    }

    // 3) Products tab: "+ إضافة قسم / فرعي" beside "+ إضافة منتج جديد" + category strip + inline subCategory dropdown
    const addProdBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('إضافة منتج جديد'));
    if (addProdBtn && !document.getElementById('v31AddCatBtn')) {
      const b = document.createElement('button');
      b.id = 'v31AddCatBtn';
      b.type = 'button';
      b.className = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm ml-2';
      b.textContent = '+ إضافة قسم / فرعي';
      b.onclick = openCatManagerModal;
      addProdBtn.parentElement.insertBefore(b, addProdBtn);
    }

    if (addProdBtn && STATE && !document.getElementById('v31CatStrip')) {
      const cardBox = addProdBtn.closest('.saas-card') || addProdBtn.parentElement?.parentElement;
      if (cardBox) {
        const cats = getCats(), subMap = getSubMap(), prods = STATE.products || [];
        const strip = document.createElement('div');
        strip.id = 'v31CatStrip';
        strip.className = 'mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs';
        strip.innerHTML = `<span class="text-[11px] font-bold text-slate-500 ml-1">أقسام متجرك:</span>` + cats.map(c => `<span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">${esc(c)} (${prods.filter(p => p.category === c).length})${(subMap[c] || []).length ? ' • ' + subMap[c].length + ' فرعي' : ''}</span>`).join('');
        cardBox.appendChild(strip);
      }
    }

    const catSel = document.getElementById('pCat');
    if (catSel && !catSel.dataset.v31Wired) {
      catSel.dataset.v31Wired = '1';
      if (!Array.from(catSel.options).some(o => o.value === '__ADD_NEW_CAT__')) {
        const opt = document.createElement('option');
        opt.value = '__ADD_NEW_CAT__';
        opt.textContent = '➕ إضافة قسم رئيسي جديد...';
        catSel.insertBefore(opt, catSel.firstChild);
        if (catSel.options.length > 1) catSel.selectedIndex = 1;
      }
      let subSel = document.getElementById('pSubCat');
      if (!subSel && catSel.parentElement) {
        subSel = document.createElement('select');
        subSel.id = 'pSubCat';
        subSel.className = 'w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold mt-2';
        catSel.parentElement.insertAdjacentElement('afterend', subSel);
      }
      if (subSel) populateSubSelect(catSel, subSel);
      catSel.addEventListener('change', async () => {
        if (catSel.value === '__ADD_NEW_CAT__') {
          const name = prompt('اكتب اسم القسم الرئيسي الجديد (مثال: شواحن، سماعات):');
          if (!name || !name.trim()) { catSel.selectedIndex = 1; return; }
          try {
            const saved = await saveNewCategory(name.trim());
            if (saved) {
              if (!Array.from(catSel.options).some(o => o.value === saved)) {
                const o = document.createElement('option'); o.value = saved; o.textContent = saved; catSel.appendChild(o);
              }
              catSel.value = saved;
            }
          } catch (e) { toast(e.message, 'error'); catSel.selectedIndex = 1; }
        }
        if (subSel) populateSubSelect(catSel, subSel);
      });
      if (subSel) {
        subSel.addEventListener('change', async () => {
          if (subSel.value !== '__ADD_NEW_SUB__') return;
          const parent = catSel.value;
          if (!parent || parent === '__ADD_NEW_CAT__') { subSel.value = ''; return; }
          const sb = prompt('اكتب اسم القسم الفرعي / الماركة داخل (' + parent + ') — مثال: Anker، Apple:');
          if (!sb || !sb.trim()) { subSel.value = ''; return; }
          try { const saved = await saveNewSubCategory(parent, sb.trim()); populateSubSelect(catSel, subSel); if (saved) subSel.value = saved; } catch (e) { toast(e.message, 'error'); subSel.value = ''; }
        });
      }
    }

    // 4) Smart Use-Case Tags inside Add Product Form (for Laptop/Phone Advisor)
    const addForm = document.getElementById('addProdForm');
    if (addForm && !document.getElementById('v33UseCasesBox')) {
      const USES = [
        { id: 'study', label: '📚 دراسة وأوفيس' },
        { id: 'programming', label: '💻 برمجة وتطوير' },
        { id: 'engineering', label: '📐 هندسة وتصميم 3D' },
        { id: 'design', label: '🎨 تصميم ومونتاج' },
        { id: 'gaming', label: '🎮 ألعاب وأداء عالي' },
        { id: 'camera', label: '📸 تصوير وكاميرا احترافية' },
        { id: 'battery', label: '🔋 بطارية ويومي' },
        { id: 'budget', label: '💰 اقتصادي وعملي' }
      ];
      const box = document.createElement('div');
      box.id = 'v33UseCasesBox';
      box.className = 'p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2';
      box.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-black text-indigo-950">🎯 يناسب استخدامات (للمستشار الذكي للزبائن):</span>
          <button type="button" id="v33AutoTagBtn" class="px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold">✨ اقتراح تلقائي من المواصفات</button>
        </div>
        <div class="flex flex-wrap gap-1.5">${USES.map(u => `<label class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-slate-700 cursor-pointer hover:border-indigo-400"><input type="checkbox" value="${u.id}" class="v33-use-cb rounded text-indigo-600" />${u.label}</label>`).join('')}</div>
      `;
      const submitBtn = addForm.querySelector('button[type="submit"]');
      if (submitBtn) addForm.insertBefore(box, submitBtn);
      else addForm.appendChild(box);

      const autoDetect = () => {
        const txt = ((document.getElementById('pName')?.value || '') + ' ' + (document.getElementById('pSpecs')?.value || '') + ' ' + (document.getElementById('pCat')?.value || '')).toLowerCase();
        const price = Number(document.getElementById('pPrice')?.value) || 0;
        const picks = new Set();
        if (/rtx|gtx|radeon|rx\s*[567]|gaming|legion|rog|tuf|omen|victus|nitro|predator|144hz|165hz/i.test(txt)) { picks.add('gaming'); picks.add('engineering'); picks.add('design'); picks.add('programming'); }
        if (/i7|i9|ryzen\s*[79]|m1|m2|m3|m4|16gb|32gb|64gb|quadro|autocad|solidworks|macbook\s*pro/i.test(txt)) { picks.add('programming'); picks.add('engineering'); picks.add('design'); }
        if (/i5|ryzen\s*5|8gb|ssd|macbook\s*air|thinkpad|ideapad|pavilion|inspiron|vivobook/i.test(txt)) { picks.add('study'); picks.add('programming'); }
        if (/i3|celeron|pentium|chromebook|office|دراسة/i.test(txt)) { picks.add('study'); picks.add('budget'); }
        if (/pro\s*max|ultra|15\s*pro|16\s*pro|14\s*pro|s23|s24|s25|pixel|كاميرا|camera|mp/i.test(txt)) { picks.add('camera'); picks.add('gaming'); }
        if (/5000|6000|بطارية|battery|a15|a25|a35|a55|redmi|poco|tecno|infinix/i.test(txt)) { picks.add('battery'); }
        if (price > 0 && price <= 350) picks.add('budget');
        if (!picks.size && txt.trim().length > 2) picks.add('study');
        box.querySelectorAll('.v33-use-cb').forEach(cb => { cb.checked = picks.has(cb.value); });
        toast('تم ترشيح الاستخدامات تلقائياً حسب المواصفات ✨');
      };
      document.getElementById('v33AutoTagBtn').onclick = autoDetect;
    }
  }

  window.RINAWI_V33_ADMIN = { openSettings, openSegments, openStand, openContent, openCatManagerModal, openScanner, openQuickInvoiceModal };
  setInterval(tickUI, 500);
})();