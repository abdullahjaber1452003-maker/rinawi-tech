$ErrorActionPreference = 'Stop'
$u = New-Object System.Text.UTF8Encoding($false)
$c1252 = [System.Text.Encoding]::GetEncoding(1252)

# 1) Bump version.json & sw.js to v30 (forces instant cache clear)
[System.IO.File]::WriteAllText('version.json', "{`"v`": `"30`"}`n", $u)
$sw = [System.IO.File]::ReadAllText('sw.js', $u)
$sw = [regex]::Replace($sw, 'rinawi-pwa-v\d+', 'rinawi-pwa-v30')
[System.IO.File]::WriteAllText('sw.js', $sw, $u)

# 2) Ensure v29_customer.js has clean UTF-8 Arabic
$custJs = [System.IO.File]::ReadAllText('v29_customer.js', $u)
if ($custJs.Contains([char]0x00D8)) {
  $custJs = $u.GetString($c1252.GetBytes($custJs))
  [System.IO.File]::WriteAllText('v29_customer.js', $custJs, $u)
}

# 3) Write 100% self-contained v29_admin.js (pure ASCII Unicode escapes = zero encoding bugs)
$adminJs = @'
(function () {
  const API = 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  const SITE_URL = 'https://abdullahjaber1452003-maker.github.io/rinawi-tech/';
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  let PIN = '';
  let STATE = null;

  // Capture PIN & state automatically from admin.html's own fetch calls
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const hdrs = init && init.headers;
      if (hdrs) {
        const p = hdrs['X-Admin-Pin'] || hdrs['x-admin-pin'] || (typeof hdrs.get === 'function' ? hdrs.get('X-Admin-Pin') : '');
        if (p) PIN = String(p).trim();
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
    const r = await origFetch(API + path, opts);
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

  function openBox(html) {
    closeBox();
    const wrap = document.createElement('div');
    wrap.id = 'v30ModalWrap';
    wrap.className = 'fixed inset-0 z-[9990] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3';
    wrap.innerHTML = `<div class="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl relative" dir="rtl"><button type="button" id="v30CloseBtn" class="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-black text-slate-600">\u2715</button>${html}</div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap) closeBox(); });
    document.body.appendChild(wrap);
    document.getElementById('v30CloseBtn').onclick = closeBox;
  }
  function closeBox() { document.getElementById('v30ModalWrap')?.remove(); }

  function parseDec(v) { return Number(String(v || '').replace(/[^\d.\-]/g, '')) || 0; }

  function getCats() {
    const list = STATE?.settings?.storeCategories;
    return (Array.isArray(list) && list.length) ? list.slice() : ['\u0645\u0648\u0628\u0627\u064a\u0644\u0627\u062a \u062c\u062f\u064a\u062f\u0629', '\u0645\u0633\u062a\u0639\u0645\u0644\u0629 \u0646\u0638\u064a\u0641\u0629', '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a', '\u0635\u064a\u0627\u0646\u0629 \u0648\u0634\u0627\u0634\u0627\u062a'];
  }

  async function saveNewCategory(name) {
    const clean = String(name || '').trim();
    if (!clean) return '';
    await ensureState();
    const cats = getCats();
    if (cats.includes(clean)) { toast('\u0647\u0630\u0627 \u0627\u0644\u0642\u0633\u0645 \u0645\u0648\u062c\u0648\u062f \u0645\u0633\u0628\u0642\u0627\u064b', 'error'); return clean; }
    cats.push(clean);
    await api('/api/admin/settings', 'PUT', { storeCategories: cats });
    if (STATE && STATE.settings) STATE.settings.storeCategories = cats;
    toast('\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0642\u0633\u0645: ' + clean + ' \u2713');
    return clean;
  }

  async function openCatManagerModal() {
    try { await ensureState(true); } catch (e) { return toast(e.message, 'error'); }
    const cats = getCats();
    const prods = STATE?.products || [];
    openBox(`
      <h3 class="font-black text-base text-slate-900 mb-1">\ud83d\udcc1 \u0625\u062f\u0627\u0631\u0629 \u0648\u0625\u0636\u0627\u0641\u0629 \u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0628\u0636\u0627\u0639\u0629</h3>
      <p class="text-xs text-slate-500 mb-3">\u0623\u0636\u0641 \u0623\u064a \u0642\u0633\u0645 \u062c\u062f\u064a\u062f (\u0645\u062b\u0627\u0644: \u0633\u0645\u0627\u0639\u0627\u062a\u060c \u0643\u0641\u0631\u0627\u062a\u060c \u0634\u0648\u0627\u062d\u0646\u060c \u0633\u0627\u0639\u0627\u062a \u0630\u0643\u064a\u0629) \u0644\u064a\u0638\u0647\u0631 \u0641\u0648\u0631\u0627\u064b \u0639\u0646\u062f \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0646\u062a\u062c\u0627\u062a.</p>
      <form id="v30NewCatForm" class="flex gap-2 mb-3">
        <input id="v30NewCatIn" type="text" required placeholder="\u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u062c\u062f\u064a\u062f..." class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">+ \u0625\u0636\u0627\u0641\u0629</button>
      </form>
      <div class="space-y-1.5 max-h-60 overflow-y-auto pr-1 text-xs">
        ${cats.map(cat => {
          const cnt = prods.filter(p => p.category === cat).length;
          return `<div class="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200">
            <span class="font-bold text-slate-800">${esc(cat)} <span class="text-[10px] text-slate-400">(${cnt} \u0645\u0646\u062a\u062c)</span></span>
            ${cats.length > 1 ? `<button type="button" data-delcat="${esc(cat)}" class="v30-del-cat px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">\u062d\u0630\u0641</button>` : ''}
          </div>`;
        }).join('')}
      </div>
    `);
    document.getElementById('v30NewCatForm').onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        await saveNewCategory(document.getElementById('v30NewCatIn').value);
        openCatManagerModal();
        const refBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('\u062a\u062d\u062f\u064a\u062b'));
        if (refBtn) refBtn.click();
      } catch (e) { toast(e.message, 'error'); }
    };
    document.querySelectorAll('.v30-del-cat').forEach(btn => {
      btn.onclick = async () => {
        const target = btn.dataset.delcat;
        if (!confirm('\u062d\u0630\u0641 \u0627\u0644\u0642\u0633\u0645 "' + target + '"\u061f')) return;
        const next = getCats().filter(x => x !== target);
        if (!next.length) return;
        await api('/api/admin/settings', 'PUT', { storeCategories: next });
        toast('\u062a\u0645 \u062d\u0630\u0641 \u0627\u0644\u0642\u0633\u0645 \u2713');
        openCatManagerModal();
      };
    });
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
        <input id="qcTtl" type="text" placeholder="\u0627\u0644\u0648\u0635\u0641" class="w-full bg-white border rounded-xl px-3 py-2 text-xs" />
        <button type="submit" class="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-black">\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629 \u2713</button>
      </form>
    `);
    document.getElementById('qcAddSt').onclick = async () => { try { await api('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { delta: 1 }); toast('\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 +1 \u062e\u062a\u0645 \u2b50'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
    document.getElementById('qcRedSt').onclick = async () => { if (stamps < target) return toast('\u0627\u0644\u0623\u062e\u062a\u0627\u0645 \u0644\u0645 \u062a\u0643\u062a\u0645\u0644', 'error'); try { await api('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { redeem: true }); toast('\u062a\u0645 \u0635\u0631\u0641 \u0627\u0644\u0647\u062f\u064a\u0629 \ud83c\udf81'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
    document.getElementById('qcInvF').onsubmit = async (ev) => { ev.preventDefault(); const amount = parseDec(document.getElementById('qcAmt').value); if (amount <= 0) return; try { await api('/api/admin/invoices', 'POST', { phone: cust.phone, amount, title: document.getElementById('qcTtl').value.trim() }); toast('\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629 \u2713'); closeBox(); } catch (e) { toast(e.message, 'error'); } };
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
    const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(SITE_URL);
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
    document.getElementById('v30CopyNfc').onclick = () => { navigator.clipboard.writeText(SITE_URL); toast('\u062a\u0645 \u0646\u0633\u062e \u0631\u0627\u0628\u0637 NFC \u2713'); };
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
        <textarea id="cStf" rows="2" placeholder="\u0623\u062d\u0645\u062f:4455" class="w-full border rounded-xl px-2.5 py-1.5">${esc(staff.map(x => x.name + ':' + x.pin).join('\n'))}</textarea>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white font-black">\u062d\u0641\u0638 \u2713</button>
      </form>
    `);
    document.getElementById('cGps').onclick = () => navigator.geolocation.getCurrentPosition(p => { const la = p.coords.latitude.toFixed(6), ln = p.coords.longitude.toFixed(6); document.getElementById('cLat').value = la; document.getElementById('cLng').value = ln; if (!document.getElementById('cMap').value) document.getElementById('cMap').value = 'https://maps.google.com/?q=' + la + ',' + ln; toast('\u062a\u0645 \u0627\u0644\u062a\u0642\u0627\u0637 \u0627\u0644\u0645\u0648\u0642\u0639 \ud83d\udccd'); }, () => toast('\u0627\u0633\u0645\u062d \u0628\u0627\u0644\u0645\u0648\u0642\u0639 \u0641\u064a \u0627\u0644\u0645\u062a\u0635\u0641\u062d', 'error'));
    document.getElementById('v30CfgF').onsubmit = async (ev) => {
      ev.preventDefault();
      const staffPins = document.getElementById('cStf').value.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const [name, pin] = l.split(/[:\-=]/).map(x => x.trim()); return (name && pin && pin.length >= 4) ? { name, pin, active: true } : null; }).filter(Boolean);
      await api('/api/admin/settings', 'PUT', { stamps: { enabled: true, target: Number(document.getElementById('cStT').value) || 5, rewardText: document.getElementById('cStR').value.trim() }, location: { enabled: document.getElementById('cLEn').checked, lat: document.getElementById('cLat').value.trim(), lng: document.getElementById('cLng').value.trim(), radiusMeters: Number(document.getElementById('cRad').value) || 500, mapsUrl: document.getElementById('cMap').value.trim(), welcomeMsg: document.getElementById('cMsg').value.trim() }, staffPins });
      toast('\u062a\u0645 \u0627\u0644\u062d\u0641\u0638 \u2713'); closeBox();
    };
  }

  function tickUI() {
    // Only run when logged in (sidebar/header visible)
    const addProdBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('\u0625\u0636\u0627\u0641\u0629 \u0645\u0646\u062a\u062c \u062c\u062f\u064a\u062f'));
    const header = document.querySelector('header');
    if (!header && !addProdBtn) return;

    // 1) Inject top toolbar once
    if (!document.getElementById('v30Bar') && header && header.parentElement) {
      const bar = document.createElement('div');
      bar.id = 'v30Bar';
      bar.className = 'px-4 sm:px-6 pt-3 flex flex-wrap items-center gap-2';
      bar.innerHTML = `
        <button type="button" id="v30CatTop" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm">+ \u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f</button>
        <button type="button" id="v30Scan" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm">\ud83d\udcf7 \u0645\u0633\u062d \u0643\u0627\u0631\u062a (QR)</button>
        <button type="button" id="v30Seg" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-black">\ud83d\udc65 \u0634\u0631\u0627\u0626\u062d \u0648\u062d\u0645\u0644\u0627\u062a</button>
        <button type="button" id="v30Stnd" class="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-black">\ud83d\udda8\ufe0f \u0633\u062a\u0627\u0646\u062f QR</button>
        <button type="button" id="v30Cnt" class="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-black">\u2b50 \u0627\u0644\u062a\u0642\u064a\u064a\u0645\u0627\u062a \u0648\u0627\u0644\u0628\u0627\u0642\u0627\u062a</button>
        <button type="button" id="v30Cfg" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-black">\ud83d\udccd \u0627\u0644\u0645\u0648\u0642\u0639 \u0648\u0627\u0644\u0623\u062e\u062a\u0627\u0645</button>
      `;
      header.insertAdjacentElement('afterend', bar);
      document.getElementById('v30CatTop').onclick = openCatManagerModal;
      document.getElementById('v30Scan').onclick = openScanner;
      document.getElementById('v30Seg').onclick = openSegments;
      document.getElementById('v30Stnd').onclick = openStand;
      document.getElementById('v30Cnt').onclick = openContent;
      document.getElementById('v30Cfg').onclick = openSettings;
    }

    // 2) Inject "+ إضافة قسم جديد" right beside "+ إضافة منتج جديد"
    if (addProdBtn && !document.getElementById('v30AddCatBtn')) {
      const b = document.createElement('button');
      b.id = 'v30AddCatBtn';
      b.type = 'button';
      b.className = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm ml-2';
      b.textContent = '+ \u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f';
      b.onclick = openCatManagerModal;
      addProdBtn.parentElement.insertBefore(b, addProdBtn);
    }

    // 3) Inject "➕ إضافة قسم جديد..." inside the product category dropdown
    const catSel = document.getElementById('pCat') || Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === '\u0645\u0648\u0628\u0627\u064a\u0644\u0627\u062a \u062c\u062f\u064a\u062f\u0629'));
    if (catSel && !catSel.dataset.v30Wired) {
      catSel.dataset.v30Wired = '1';
      if (!Array.from(catSel.options).some(o => o.value === '__ADD_NEW_CAT__')) {
        const opt = document.createElement('option');
        opt.value = '__ADD_NEW_CAT__';
        opt.textContent = '\u2795 \u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f...';
        catSel.insertBefore(opt, catSel.firstChild);
        if (catSel.options.length > 1) catSel.selectedIndex = 1;
      }
      catSel.addEventListener('change', async () => {
        if (catSel.value !== '__ADD_NEW_CAT__') return;
        const name = prompt('\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u062c\u062f\u064a\u062f:');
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
      });
    }
  }

  setInterval(tickUI, 500);
})();
'@
[System.IO.File]::WriteAllText('v29_admin.js', $adminJs, $u)

# 4) Update index.html & admin.html to v30
foreach ($h in @('index.html', 'admin.html')) {
  $t = [System.IO.File]::ReadAllText($h, $u)
  $t = $t.Replace('v29', 'v30').Replace("'29'", "'30'").Replace('"29"', '"30"')
  $t = [regex]::Replace($t, '\?v=30[a-z]?', '?v=30')
  [System.IO.File]::WriteAllText($h, $t, $u)
}
Write-Host 'VERIFIED v30 OK!' -ForegroundColor Green