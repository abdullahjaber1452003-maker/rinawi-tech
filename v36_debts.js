(function () {
  const API = 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  let PIN = '';
  let STATE = null;
  let searchQ = '';
  let sortBy = 'asc';
  let formCur = 'USD';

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
        res.clone().json().then(d => { STATE = d; mountDebtsV36(true); }).catch(() => {});
      }
    } catch {}
    return res;
  };

  function getPin() {
    if (PIN) return PIN;
    for (const st of [sessionStorage, localStorage]) {
      for (let i = 0; i < st.length; i++) {
        const k = st.key(i) || '';
        if (/pin/i.test(k)) {
          const v = String(st.getItem(k) || '').trim();
          if (v && v.length >= 4 && v.length <= 20) { PIN = v; return PIN; }
        }
      }
    }
    return '';
  }

  async function api(path, method, body) {
    const opts = { method: method || 'GET', headers: { 'Content-Type': 'application/json', 'X-Admin-Pin': getPin() } };
    if (body !== undefined && body !== null) opts.body = JSON.stringify(body);
    const r = await origFetch(API + path, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
    return d;
  }

  function toast(msg, err) {
    const el = document.createElement('div');
    el.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2.5 rounded-2xl text-xs font-black text-white shadow-xl ' + (err ? 'bg-rose-600' : 'bg-emerald-600');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function parseDec(v) { return Number(String(v || '').replace(/[^\d.\-]/g, '')) || 0; }
  function getRate() { return Number(STATE?.settings?.lbpRate) || 89500; }
  function fmtUsd(n) { return '$' + (Number(n) || 0).toFixed(2); }
  function fmtLbp(n) { return Math.round(Number(n) || 0).toLocaleString('en-US') + ' \u0644.\u0644'; }
  function refreshAdmin() {
    const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('\u062a\u062d\u062f\u064a\u062b'));
    if (b) b.click();
  }

  function openModal(html) {
    closeModal();
    const w = document.createElement('div');
    w.id = 'v36Modal';
    w.className = 'fixed inset-0 z-[9995] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3';
    w.innerHTML = `<div class="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl relative max-h-[88vh] overflow-y-auto" dir="rtl"><button type="button" id="v36Close" class="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-black text-slate-600">\u2715</button>${html}</div>`;
    w.onclick = e => { if (e.target === w) closeModal(); };
    document.body.appendChild(w);
    document.getElementById('v36Close').onclick = closeModal;
  }
  function closeModal() { document.getElementById('v36Modal')?.remove(); }

  function openPayModal(group, singleDebt) {
    const rate0 = getRate();
    const maxRem = singleDebt ? Number(singleDebt.remainingAmount || 0) : Number(group.totalRem || 0);
    let payCur = 'USD';
    const titleTxt = singleDebt ? (group.name + ' \u2014 ' + singleDebt.title) : (group.name + ' (\u0645\u0646 \u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u062f\u064a\u0646)');
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-1">\ud83d\udcb5 \u062a\u0633\u062c\u064a\u0644 \u062f\u0641\u0639\u0629 \u2014 ${esc(titleTxt)}</h3>
      <p class="text-xs text-slate-500 mb-3">\u0627\u0644\u0645\u062a\u0628\u0642\u064a: <b class="text-rose-700 font-num">${fmtUsd(maxRem)}</b> <span class="text-slate-400">(${fmtLbp(maxRem * rate0)})</span></p>
      <div class="grid grid-cols-2 gap-1.5 mb-3 text-xs">
        <button type="button" id="v36CurUsd" class="py-2 rounded-xl font-black bg-emerald-600 text-white shadow-sm">$ \u062f\u0648\u0644\u0627\u0631 (USD)</button>
        <button type="button" id="v36CurLbp" class="py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200">\u0644.\u0644 \u0644\u0628\u0646\u0627\u0646\u064a (LBP)</button>
      </div>
      <form id="v36PayF" class="space-y-3 text-xs">
        <div class="flex gap-1.5">
          <input id="v36PayAmt" type="text" inputmode="decimal" required placeholder="\u0627\u0644\u0645\u0628\u0644\u063a \u0627\u0644\u0645\u062f\u0641\u0648\u0639 $" class="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-num font-black text-sm" />
          <button type="button" id="v36PayFull" class="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-black whitespace-nowrap">\u0643\u0627\u0645\u0644 \u0627\u0644\u0645\u0628\u0644\u063a</button>
        </div>
        <div id="v36RateBox" class="hidden grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200">
          <div>
            <label class="block text-[10px] font-bold text-amber-900 mb-0.5">\u0633\u0639\u0631 \u0627\u0644\u0635\u0631\u0641 (\u0644.\u0644)</label>
            <input id="v36PayRate" type="number" value="${rate0}" class="w-full bg-white border border-amber-300 rounded-lg px-2 py-1 font-num font-bold text-xs" />
          </div>
          <div class="flex flex-col justify-center">
            <span class="text-[10px] text-amber-800 font-bold">\u064a\u0639\u0627\u062f\u0644 \u0628\u0627\u0644\u062f\u0648\u0644\u0627\u0631:</span>
            <strong id="v36EqUsd" class="font-num text-sm text-emerald-700">$0.00</strong>
          </div>
        </div>
        <input id="v36PayNote" type="text" placeholder="\u0645\u0644\u0627\u062d\u0638\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a - \u0645\u062b\u0627\u0644: \u0643\u0627\u0634 / Whish)" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2" />
        <button type="submit" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm">\u062a\u0623\u0643\u064a\u062f \u0627\u0644\u062f\u0641\u0639\u0629 \u2713</button>
      </form>
    `);

    const amtIn = document.getElementById('v36PayAmt');
    const rateIn = document.getElementById('v36PayRate');
    const rateBox = document.getElementById('v36RateBox');
    const eqUsd = document.getElementById('v36EqUsd');

    const updEq = () => {
      const r = Math.max(1000, parseDec(rateIn.value) || rate0);
      const raw = parseDec(amtIn.value);
      const usd = payCur === 'LBP' ? (raw / r) : raw;
      eqUsd.textContent = fmtUsd(usd);
    };

    document.getElementById('v36CurUsd').onclick = () => {
      payCur = 'USD';
      document.getElementById('v36CurUsd').className = 'py-2 rounded-xl font-black bg-emerald-600 text-white shadow-sm';
      document.getElementById('v36CurLbp').className = 'py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200';
      amtIn.placeholder = '\u0627\u0644\u0645\u0628\u0644\u063a \u0627\u0644\u0645\u062f\u0641\u0648\u0639 $';
      rateBox.classList.add('hidden');
      amtIn.value = '';
      updEq();
    };
    document.getElementById('v36CurLbp').onclick = () => {
      payCur = 'LBP';
      document.getElementById('v36CurLbp').className = 'py-2 rounded-xl font-black bg-amber-500 text-white shadow-sm';
      document.getElementById('v36CurUsd').className = 'py-2 rounded-xl font-black bg-slate-100 text-slate-700 hover:bg-slate-200';
      amtIn.placeholder = '\u0627\u0644\u0645\u0628\u0644\u063a \u0628\u0627\u0644\u0644\u064a\u0631\u0629 (\u0645\u062b\u0627\u0644: 1000000)';
      rateBox.classList.remove('hidden');
      amtIn.value = '';
      updEq();
    };
    document.getElementById('v36PayFull').onclick = () => {
      const r = Math.max(1000, parseDec(rateIn.value) || rate0);
      amtIn.value = payCur === 'LBP' ? String(Math.round(maxRem * r)) : maxRem.toFixed(2);
      updEq();
    };
    amtIn.oninput = updEq;
    rateIn.oninput = updEq;

    document.getElementById('v36PayF').onsubmit = async (ev) => {
      ev.preventDefault();
      const r = Math.max(1000, parseDec(rateIn.value) || rate0);
      const raw = parseDec(amtIn.value);
      const usdTotal = payCur === 'LBP' ? Number((raw / r).toFixed(2)) : Number(raw.toFixed(2));
      if (usdTotal <= 0) return toast('\u0623\u062f\u062e\u0644 \u0645\u0628\u0644\u063a\u0627\u064b \u0635\u062d\u064a\u062d\u0627\u064b', true);
      const note = document.getElementById('v36PayNote').value.trim();
      try {
        if (singleDebt) {
          await api('/api/admin/debts/' + encodeURIComponent(singleDebt.id) + '/pay', 'POST', {
            amount: usdTotal, currency: payCur, originalAmount: raw, lbpRate: r, note
          });
        } else {
          let left = usdTotal;
          const ordered = group.items.slice().reverse();
          for (const it of ordered) {
            if (left <= 0.009) break;
            const rem = Number(it.remainingAmount || 0);
            if (rem <= 0) continue;
            const chunk = Number(Math.min(left, rem).toFixed(2));
            const chunkOrig = payCur === 'LBP' ? Math.round(chunk * r) : chunk;
            await api('/api/admin/debts/' + encodeURIComponent(it.id) + '/pay', 'POST', {
              amount: chunk, currency: payCur, originalAmount: chunkOrig, lbpRate: r, note
            });
            left = Number((left - chunk).toFixed(2));
          }
        }
        toast('\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u0641\u0639\u0629 \u0628\u0646\u062c\u0627\u062d \u2713');
        closeModal();
        refreshAdmin();
      } catch (e) { toast(e.message, true); }
    };
  }

  function openEditDebtModal(d) {
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-3">\u270e \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u062f\u064a\u0646 / \u0627\u0644\u0639\u0631\u0628\u0648\u0646</h3>
      <form id="v38EditF" class="space-y-2.5 text-xs">
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0627\u0633\u0645 \u0627\u0644\u0632\u0628\u0648\u0646</label>
          <input id="v38EName" type="text" required value="${esc(d.customerName || '')}" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641 (\u0644\u0644\u0648\u0627\u062a\u0633\u0627\u0628)</label>
          <input id="v38EPhone" type="tel" value="${esc(d.customerPhone || '')}" placeholder="\u0645\u062b\u0627\u0644: 70123456" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-num" />
          <label class="inline-flex items-center gap-1.5 mt-1 text-[11px] font-bold text-blue-700 cursor-pointer">
            <input id="v38EAllPh" type="checkbox" checked class="rounded" /> \u062a\u0637\u0628\u064a\u0642 \u0627\u0644\u0631\u0642\u0645 \u0639\u0644\u0649 \u0643\u0644 \u062f\u064a\u0648\u0646 \u0647\u0630\u0627 \u0627\u0644\u0632\u0628\u0648\u0646 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b
          </label>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0627\u0644\u0628\u064a\u0627\u0646</label>
            <input id="v38ETitle" type="text" required value="${esc(d.title || '')}" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0627\u0644\u0646\u0648\u0639</label>
            <select id="v38EType" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold">
              <option value="debt" ${d.type !== 'deposit' ? 'selected' : ''}>\u062f\u064a\u0646 / \u062d\u0633\u0627\u0628 \u0645\u0641\u062a\u0648\u062d</option>
              <option value="deposit" ${d.type === 'deposit' ? 'selected' : ''}>\u0639\u0631\u0628\u0648\u0646</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a ($)</label>
            <input id="v38ETot" type="text" inputmode="decimal" required value="${Number(d.totalAmount || 0)}" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-num font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0627\u0633\u062a\u062d\u0642\u0627\u0642</label>
            <input id="v38EDue" type="date" value="${esc(d.dueDate || '')}" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2" />
          </div>
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">\u0645\u0644\u0627\u062d\u0638\u0629</label>
          <input id="v38ENotes" type="text" value="${esc(d.notes || '')}" placeholder="\u0623\u0636\u0641 \u0645\u0644\u0627\u062d\u0638\u0629..." class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm">\u062d\u0641\u0638 \u0627\u0644\u062a\u0639\u062f\u064a\u0644\u0627\u062a \u2713</button>
      </form>
    `);
    document.getElementById('v38EditF').onsubmit = async (ev) => {
      ev.preventDefault();
      const totalAmount = parseDec(document.getElementById('v38ETot').value);
      if (totalAmount <= 0) return toast('\u0623\u062f\u062e\u0644 \u0645\u0628\u0644\u063a\u0627\u064b \u0635\u062d\u064a\u062d\u0627\u064b', true);
      try {
        await api('/api/admin/debts/' + encodeURIComponent(d.id), 'PATCH', {
          customerName: document.getElementById('v38EName').value.trim(),
          customerPhone: document.getElementById('v38EPhone').value.trim(),
          applyPhoneToAll: document.getElementById('v38EAllPh').checked,
          title: document.getElementById('v38ETitle').value.trim(),
          type: document.getElementById('v38EType').value,
          totalAmount,
          dueDate: document.getElementById('v38EDue').value,
          notes: document.getElementById('v38ENotes').value.trim()
        });
        toast('\u062a\u0645 \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u062f\u064a\u0646 \u0628\u0646\u062c\u0627\u062d \u2713');
        closeModal();
        refreshAdmin();
      } catch (e) { toast(e.message, true); }
    };
  }

  function openHistoryModal(group) {
    const allForCust = (STATE?.debts || []).filter(d => {
      const k1 = (d.customerPhone || '').trim() || (d.customerName || '').trim().toLowerCase();
      return k1 === group.key;
    });
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-1">\ud83d\udcdc \u0633\u062c\u0644 \u0627\u0644\u062f\u064a\u0648\u0646 \u0648\u0627\u0644\u062f\u0641\u0639\u0627\u062a \u2014 ${esc(group.name)}</h3>
      <p class="text-xs text-slate-500 mb-3">\u0627\u0644\u0645\u062a\u0628\u0642\u064a \u0627\u0644\u062d\u0627\u0644\u064a: <b class="text-rose-700 font-num">${fmtUsd(group.totalRem)}</b></p>
      <div class="space-y-3 text-xs">
        ${allForCust.map(d => {
          const pays = Array.isArray(d.payments) ? d.payments : [];
          return `
            <div class="p-3 rounded-2xl border ${d.status === 'settled' ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200'} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <b class="text-slate-900">${d.type === 'deposit' ? '\ud83d\udcdd ' : '\ud83d\udcd2 '}${esc(d.title)}</b>
                  <span class="block text-[10px] text-slate-400 font-num">${String(d.createdAt || '').slice(0, 10)}${d.dueDate ? ' \u2022 \u0627\u0633\u062a\u062d\u0642\u0627\u0642: ' + esc(d.dueDate) : ''}</span>
                  ${d.notes ? `<span class="block text-[11px] text-amber-800 font-bold mt-0.5">\ud83d\udcdd ${esc(d.notes)}</span>` : ''}
                </div>
                <span class="px-2 py-0.5 rounded-full font-num font-black text-[11px] ${d.status === 'settled' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}">
                  ${d.status === 'settled' ? '\u0645\u0633\u062f\u0651\u062f \u2713' : ('\u0645\u062a\u0628\u0642\u064a ' + fmtUsd(d.remainingAmount))}
                </span>
              </div>
              <div class="text-[11px] text-slate-600 font-num">\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a: <b>${fmtUsd(d.totalAmount)}</b> \u2022 \u0627\u0644\u0645\u062f\u0641\u0648\u0639: <b class="text-emerald-700">${fmtUsd(d.paidAmount)}</b></div>
              ${pays.length ? `
                <div class="space-y-1 pt-1.5 border-t border-slate-200/80">
                  <div class="text-[10px] font-black text-slate-500">\u0633\u062c\u0644 \u0627\u0644\u062f\u0641\u0639\u0627\u062a (${pays.length}):</div>
                  ${pays.map(p => `
                    <div class="flex items-center justify-between bg-white rounded-xl px-2.5 py-1.5 border border-slate-100 text-[11px]">
                      <div>
                        <b class="text-emerald-700 font-num">+${fmtUsd(p.amountUsd)}</b>
                        ${p.currency === 'LBP' ? `<span class="text-amber-700 font-bold mr-1">(${fmtLbp(p.originalAmount)})</span>` : '<span class="text-slate-400 mr-1">(USD)</span>'}
                        ${p.note ? `<span class="text-slate-500"> \u2022 ${esc(p.note)}</span>` : ''}
                      </div>
                      <span class="font-num text-[10px] text-slate-400">${esc(p.date || '')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : '<div class="text-[10px] text-slate-400">\u0644\u0627 \u062a\u0648\u062c\u062f \u062f\u0641\u0639\u0627\u062a \u0645\u0633\u062c\u0644\u0629 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0628\u0646\u062f \u0628\u0639\u062f.</div>'}
            </div>
          `;
        }).join('')}
      </div>
    `);
  }

  function mountDebtsV36(force) {
    const header = document.querySelector('header');
    if (!header || !header.textContent.includes('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646')) return;
    const main = document.querySelector('main');
    if (!main || !STATE) return;
    if (!force && document.getElementById('v36DebtsRoot')) return;

    const custs = STATE.customers || [];
    const debts = STATE.debts || [];
    const rate = getRate();
    const openDebts = debts.filter(d => d.status !== 'settled' && Number(d.remainingAmount) > 0);
    const settledDebts = debts.filter(d => d.status === 'settled' || Number(d.remainingAmount) <= 0).slice(0, 15);
    const totalOpenRem = openDebts.reduce((s, d) => s + (Number(d.remainingAmount) || 0), 0);

    const savedPeople = [];
    const seenKeys = new Set();
    custs.forEach(c => {
      const k = (c.phone || '').trim() || (c.name || '').trim().toLowerCase();
      if (!seenKeys.has(k)) { seenKeys.add(k); savedPeople.push({ name: c.name, phone: c.phone, tag: '\u0645\u0633\u062c\u0651\u0644' }); }
    });
    debts.forEach(d => {
      const k = (d.customerPhone || '').trim() || (d.customerName || '').trim().toLowerCase();
      if (k && !seenKeys.has(k)) { seenKeys.add(k); savedPeople.push({ name: d.customerName, phone: d.customerPhone || '', tag: '\u0645\u062d\u0641\u0648\u0638 \u0628\u0627\u0644\u062f\u064a\u0648\u0646' }); }
    });

    const grouped = {};
    openDebts.forEach(d => {
      const key = (d.customerPhone || '').trim() || (d.customerName || '\u063a\u064a\u0631 \u0645\u0633\u0645\u0649').trim().toLowerCase();
      if (!grouped[key]) grouped[key] = { key, name: d.customerName || '\u0632\u0628\u0648\u0646', phone: d.customerPhone || '', totalRem: 0, items: [] };
      if (!grouped[key].phone && d.customerPhone) grouped[key].phone = d.customerPhone;
      grouped[key].totalRem += Number(d.remainingAmount) || 0;
      grouped[key].items.push(d);
    });

    const q = searchQ.trim().toLowerCase();
    let groups = Object.values(grouped).filter(g =>
      !q || g.name.toLowerCase().includes(q) || g.phone.includes(q) || g.items.some(it => (it.title || '').toLowerCase().includes(q) || (it.notes || '').toLowerCase().includes(q))
    );
    if (sortBy === 'asc') groups.sort((a, b) => a.totalRem - b.totalRem);
    else if (sortBy === 'desc') groups.sort((a, b) => b.totalRem - a.totalRem);
    else groups.sort((a, b) => a.name.localeCompare(b.name, 'ar'));

    main.innerHTML = `
      <div id="v36DebtsRoot" class="space-y-4">
        <div class="saas-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-black text-slate-900 text-base">\ud83d\udcd2 \u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646 \u0648\u0627\u0644\u0639\u0631\u0627\u0628\u064a\u0646</h3>
              <p class="text-xs text-slate-500">\u062a\u0633\u062c\u064a\u0644 \u0628\u0627\u0644\u062f\u0648\u0644\u0627\u0631 \u0623\u0648 \u0627\u0644\u0644\u064a\u0631\u0629 \u2022 \u062d\u0641\u0638 \u062a\u0644\u0642\u0627\u0626\u064a \u0644\u0644\u0623\u0633\u0645\u0627\u0621 \u2022 \u0633\u062c\u0644 \u0643\u0627\u0645\u0644 \u0644\u0644\u062f\u0641\u0639\u0627\u062a</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-black px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-num">\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a: ${fmtUsd(totalOpenRem)}</span>
              <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-num">${fmtLbp(totalOpenRem * rate)}</span>
            </div>
          </div>

          <form id="v36AddDebtF" class="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-black text-slate-700">+ \u0625\u0636\u0627\u0641\u0629 \u062f\u064a\u0646 \u0623\u0648 \u0639\u0631\u0628\u0648\u0646 \u062c\u062f\u064a\u062f</span>
              <div class="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                <button type="button" id="v36FCurUsd" class="px-2.5 py-1 rounded-lg font-black ${formCur === 'USD' ? 'bg-blue-600 text-white' : 'text-slate-600'}">$ \u062f\u0648\u0644\u0627\u0631</button>
                <button type="button" id="v36FCurLbp" class="px-2.5 py-1 rounded-lg font-black ${formCur === 'LBP' ? 'bg-amber-500 text-white' : 'text-slate-600'}">\u0644.\u0644 \u0644\u0628\u0646\u0627\u0646\u064a</button>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <select id="v36SavedSel" class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-bold">
                <option value="">\u2014 \u0627\u062e\u062a\u0631 \u0627\u0633\u0645\u0627\u064b \u0645\u062d\u0641\u0648\u0638\u0627\u064b (${savedPeople.length}) \u2014</option>
                ${savedPeople.map(p => `<option value="${esc(p.phone)}" data-name="${esc(p.name)}">${esc(p.name)}${p.phone && !/^00\d{6}$/.test(p.phone) ? ' (' + esc(p.phone) + ')' : ''} \u2014 ${p.tag}</option>`).join('')}
              </select>
              <div class="col-span-2 relative"><input id="v36NameIn" type="text" autocomplete="off" placeholder="\u0623\u0648 \u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0632\u0628\u0648\u0646 (\u064a\u0642\u062a\u0631\u062d \u0644\u0643 \u0627\u0644\u0623\u0642\u0631\u0628 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b)..." class="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-bold" /><div id="v36NameSug" class="hidden absolute right-0 left-0 top-full mt-1 bg-white border border-blue-200 rounded-xl shadow-xl z-50 max-h-48 overflow-y-auto divide-y divide-slate-100"></div></div>
              <input id="v36PhoneIn" type="tel" placeholder="\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a - \u0644\u0644\u0648\u0627\u062a\u0633\u0627\u0628)" class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-num" />
              <select id="v36TypeIn" class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-bold"><option value="debt">\u062f\u064a\u0646 / \u062d\u0633\u0627\u0628 \u0645\u0641\u062a\u0648\u062d</option><option value="deposit">\u0639\u0631\u0628\u0648\u0646 \u0637\u0644\u0628 / \u0635\u064a\u0627\u0646\u0629</option></select>
              <input id="v36TitleIn" type="text" placeholder="\u0627\u0644\u0628\u064a\u0627\u0646 (\u0645\u062b\u0627\u0644: \u0644\u0627\u0628\u062a\u0648\u0628\u060c \u0634\u0627\u0634\u0629...)" class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2" />
              <input id="v36NotesIn" type="text" placeholder="\u0645\u0644\u0627\u062d\u0638\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)..." class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2" />
              <input id="v36TotIn" type="text" inputmode="decimal" required placeholder="${formCur === 'LBP' ? '\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a (\u0644.\u0644)' : '\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a $'}" class="col-span-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-num font-bold" />
              <input id="v36PaidIn" type="text" inputmode="decimal" value="0" placeholder="${formCur === 'LBP' ? '\u0627\u0644\u0645\u062f\u0641\u0648\u0639 (\u0644.\u0644)' : '\u0627\u0644\u0645\u062f\u0641\u0648\u0639 $'}" class="col-span-1 bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-num" />
              <input id="v36DueIn" type="date" class="col-span-1 bg-white border border-slate-200 rounded-xl px-2 py-2" />
              <button type="submit" class="col-span-2 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black">+ \u062a\u0633\u062c\u064a\u0644 \u0641\u064a \u0627\u0644\u062f\u0641\u062a\u0631</button>
            </div>
            ${formCur === 'LBP' ? `<div class="text-[11px] text-amber-800 font-bold">\ud83d\udcb1 \u0633\u064a\u062a\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0639\u0644\u0649 \u0633\u0639\u0631 \u0635\u0631\u0641 <b class="font-num">${rate.toLocaleString('en-US')}</b> \u0644.\u0644 \u2014 <span id="v36FormEq" class="text-emerald-700 font-num">$0.00</span></div>` : ''}
          </form>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <input id="v36SearchIn" type="search" value="${esc(searchQ)}" placeholder="\ud83d\udd0d \u0627\u0628\u062d\u062b \u0628\u0627\u0633\u0645 \u0627\u0644\u0632\u0628\u0648\u0646 \u0623\u0648 \u0627\u0644\u0647\u0627\u062a\u0641 \u0623\u0648 \u0627\u0644\u0628\u064a\u0627\u0646..." class="flex-1 min-w-[200px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
            <select id="v36SortSel" class="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold">
              <option value="asc" ${sortBy === 'asc' ? 'selected' : ''}>\u2b06\ufe0f \u0645\u0646 \u0627\u0644\u0623\u0642\u0644 \u0644\u0644\u0623\u0643\u062b\u0631 ($)</option>
              <option value="desc" ${sortBy === 'desc' ? 'selected' : ''}>\u2b07\ufe0f \u0645\u0646 \u0627\u0644\u0623\u0643\u062b\u0631 \u0644\u0644\u0623\u0642\u0644 ($)</option>
              <option value="name" ${sortBy === 'name' ? 'selected' : ''}>\ud83d\udd24 \u062d\u0633\u0628 \u0627\u0644\u0627\u0633\u0645 (\u0623 - \u064a)</option>
            </select>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${groups.length ? groups.map((g, gi) => {
              const summaryLines = g.items.map(it => '\u2022 ' + it.title + ': ' + fmtUsd(it.remainingAmount)).join('\n');
              const waUrl = g.phone && !/^00\d{6}$/.test(g.phone)
                ? 'https://wa.me/' + (g.phone.startsWith('961') ? g.phone : '961' + g.phone.replace(/^0+/, '')) + '?text=' + encodeURIComponent('\u0645\u0631\u062d\u0628\u0627\u064b ' + g.name + '\u060c \u062a\u0630\u0643\u064a\u0631 \u0645\u0646 Rinawi Tech \u0628\u062d\u0633\u0627\u0628\u0643:\n' + summaryLines + '\n\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0645\u062a\u0628\u0642\u064a: ' + fmtUsd(g.totalRem))
                : '';
              return `
                <div class="p-4 rounded-2xl bg-rose-50/40 border border-rose-200 space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b class="text-sm text-slate-900">${esc(g.name)}</b>
                      ${g.phone && !/^00\d{6}$/.test(g.phone) ? `<span class="block font-num text-[11px] text-slate-500">${esc(g.phone)}</span>` : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-num text-sm font-black px-2.5 py-1 rounded-xl bg-rose-600 text-white">${fmtUsd(g.totalRem)}</span>
                      <button type="button" data-gpay="${gi}" class="v36-gpay px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">\ud83d\udcb5 \u062f\u0641\u0639\u0629</button>
                      <button type="button" data-ghist="${gi}" class="v36-ghist px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">\ud83d\udcdc \u0627\u0644\u0633\u062c\u0644</button>
                      ${waUrl ? `<a href="${waUrl}" target="_blank" class="px-2 py-1 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold">\ud83d\udcac</a>` : ''}
                    </div>
                  </div>
                  <div class="space-y-1.5 pt-2 border-t border-rose-200/70">
                    ${g.items.map(d => `
                      <div class="flex items-center justify-between gap-2 bg-white rounded-xl p-2 border border-slate-200 text-xs">
                        <div class="min-w-0">
                          <b class="text-slate-800 block truncate">${d.type === 'deposit' ? '\ud83d\udcdd ' : '\ud83d\udcd2 '}${esc(d.title)}</b>
                          <span class="text-[11px] text-slate-500 font-num">\u0625\u062c\u0645\u0627\u0644\u064a ${fmtUsd(d.totalAmount)} \u2022 \u0645\u062f\u0641\u0648\u0639 ${fmtUsd(d.paidAmount)} \u2022 <b class="text-rose-700">\u0645\u062a\u0628\u0642\u064a ${fmtUsd(d.remainingAmount)}</b></span>
                          ${d.notes ? `<span class="block text-[10px] text-amber-800 font-bold mt-0.5 truncate">\ud83d\udcdd ${esc(d.notes)}</span>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" data-gi="${gi}" data-did="${esc(d.id)}" class="v36-ipay px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">\ud83d\udcb5 \u062f\u0641\u0639\u0629</button><button type="button" data-gi="${gi}" data-did="${esc(d.id)}" class="v36-iedit px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold">\u270e \u062a\u0639\u062f\u064a\u0644</button>
                          <button type="button" data-ddel="${esc(d.id)}" class="v36-ddel px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold">\u062d\u0630\u0641</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('') : '<div class="col-span-full text-center py-8 text-xs text-slate-400 font-bold">\u0644\u0627 \u062a\u0648\u062c\u062f \u062f\u064a\u0648\u0646 \u0645\u0637\u0627\u0628\u0642\u0629 \u2713</div>'}
          </div>
        </div>
        ${settledDebts.length ? `<div class="saas-card rounded-3xl p-4"><h4 class="font-black text-slate-700 text-xs mb-2">\u2713 \u062d\u0633\u0627\u0628\u0627\u062a \u0645\u0633\u062f\u0651\u062f\u0629 \u0645\u0624\u062e\u0631\u0627\u064b (${settledDebts.length})</h4><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${settledDebts.map(d => `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"><span><b>${esc(d.customerName)}</b> \u2014 ${esc(d.title)}</span><div class="flex items-center gap-2"><span class="font-num font-bold text-emerald-700">${fmtUsd(d.totalAmount)} \u2713</span><button type="button" data-ddel="${esc(d.id)}" class="v36-ddel text-rose-500 font-bold">\u2715</button></div></div>`).join('')}</div></div>` : ''}
      </div>
    `;

    document.getElementById('v36FCurUsd').onclick = () => { formCur = 'USD'; mountDebtsV36(true); };
    document.getElementById('v36FCurLbp').onclick = () => { formCur = 'LBP'; mountDebtsV36(true); };
    const savedSel = document.getElementById('v36SavedSel');
    const nameIn = document.getElementById('v36NameIn');
    const phoneIn = document.getElementById('v36PhoneIn');
    savedSel.onchange = () => {
      const opt = savedSel.options[savedSel.selectedIndex];
      if (opt && opt.dataset.name) nameIn.value = opt.dataset.name;
      if (savedSel.value && !/^00\d{6}$/.test(savedSel.value)) phoneIn.value = savedSel.value;
      else phoneIn.value = '';
    };
    const sugBox = document.getElementById('v36NameSug');
    const normAr = s => String(s || '').toLowerCase().replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0629/g, '\u0647').replace(/\u0649/g, '\u064a').trim();
    const showNameSugs = () => {
      if (!sugBox) return;
      const val = normAr(nameIn.value);
      if (!val) { sugBox.classList.add('hidden'); sugBox.innerHTML = ''; return; }
      const matches = savedPeople
        .map(p => {
          const nn = normAr(p.name);
          const ph = String(p.phone || '');
          let rank = 0;
          if (nn.startsWith(val)) rank = 3;
          else if (nn.includes(val)) rank = 2;
          else if (ph && ph.includes(val)) rank = 1;
          return { p, rank };
        })
        .filter(x => x.rank > 0)
        .sort((a, b) => b.rank - a.rank || a.p.name.localeCompare(b.p.name, 'ar'))
        .slice(0, 8);
      if (!matches.length) { sugBox.classList.add('hidden'); sugBox.innerHTML = ''; return; }
      sugBox.innerHTML = matches.map((m, idx) => `
        <button type="button" data-sug-idx="${idx}" class="v36-sug-item w-full text-right px-3 py-2 hover:bg-blue-50 flex items-center justify-between gap-2 text-xs">
          <span class="font-black text-slate-900">${esc(m.p.name)}</span>
          <span class="text-[10px] font-num text-slate-500">${m.p.phone && !/^00\d{6}$/.test(m.p.phone) ? esc(m.p.phone) : m.p.tag}</span>
        </button>
      `).join('');
      sugBox.classList.remove('hidden');
      sugBox.querySelectorAll('.v36-sug-item').forEach(btn => {
        btn.onmousedown = (ev) => {
          ev.preventDefault();
          const chosen = matches[Number(btn.dataset.sugIdx)].p;
          nameIn.value = chosen.name;
          if (chosen.phone && !/^00\d{6}$/.test(chosen.phone)) phoneIn.value = chosen.phone;
          else phoneIn.value = '';
          const optIdx = Array.from(savedSel.options).findIndex(o => o.dataset.name === chosen.name);
          if (optIdx >= 0) savedSel.selectedIndex = optIdx;
          sugBox.classList.add('hidden');
        };
      });
    };
    nameIn.oninput = showNameSugs;
    nameIn.onfocus = showNameSugs;
    nameIn.onblur = () => setTimeout(() => sugBox && sugBox.classList.add('hidden'), 180);
    const totIn = document.getElementById('v36TotIn');
    const eqEl = document.getElementById('v36FormEq');
    if (totIn && eqEl) totIn.oninput = () => { eqEl.textContent = fmtUsd(parseDec(totIn.value) / rate); };

    document.getElementById('v36AddDebtF').onsubmit = async (ev) => {
      ev.preventDefault();
      const selOpt = savedSel.options[savedSel.selectedIndex];
      const phone = phoneIn.value.trim() || savedSel.value || '';
      const customerName = nameIn.value.trim() || (selOpt && selOpt.dataset.name) || '';
      const debtType = document.getElementById('v36TypeIn').value;
      const title = document.getElementById('v36TitleIn').value.trim() || (debtType === 'deposit' ? '\u0639\u0631\u0628\u0648\u0646' : '\u062f\u064a\u0646 \u0639\u0627\u0645');
      const notes = document.getElementById('v36NotesIn').value.trim();
      const rawTot = parseDec(totIn.value);
      const rawPaid = parseDec(document.getElementById('v36PaidIn').value);
      const totalAmount = formCur === 'LBP' ? Number((rawTot / rate).toFixed(2)) : rawTot;
      const paidAmount = formCur === 'LBP' ? Number((rawPaid / rate).toFixed(2)) : rawPaid;
      if (!customerName || totalAmount <= 0) return toast('\u0623\u062f\u062e\u0644 \u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0645\u0628\u0644\u063a \u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a', true);
      try {
        await api('/api/admin/debts', 'POST', {
          customerPhone: phone, customerName, type: document.getElementById('v36TypeIn').value,
          title, notes, totalAmount, paidAmount, dueDate: document.getElementById('v36DueIn').value,
          currency: formCur, lbpAmount: formCur === 'LBP' ? rawTot : 0, paidOriginal: rawPaid, lbpRate: rate
        });
        toast('\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u064a\u0646 \u0648\u062d\u0641\u0638 \u0627\u0644\u0627\u0633\u0645 \u2713');
        refreshAdmin();
      } catch (e) { toast(e.message, true); }
    };

    const sIn = document.getElementById('v36SearchIn');
    sIn.oninput = (e) => {
      searchQ = e.target.value;
      const pos = e.target.selectionStart;
      mountDebtsV36(true);
      const el = document.getElementById('v36SearchIn');
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    };
    document.getElementById('v36SortSel').onchange = (e) => { sortBy = e.target.value; mountDebtsV36(true); };
    document.querySelectorAll('.v36-gpay').forEach(b => b.onclick = () => openPayModal(groups[Number(b.dataset.gpay)], null));
    document.querySelectorAll('.v36-ghist').forEach(b => b.onclick = () => openHistoryModal(groups[Number(b.dataset.ghist)]));
    document.querySelectorAll('.v36-ipay').forEach(b => b.onclick = () => {
      const g = groups[Number(b.dataset.gi)];
      const d = g && g.items.find(x => x.id === b.dataset.did);
      if (g && d) openPayModal(g, d);
    });
    document.querySelectorAll('.v36-iedit').forEach(b => b.onclick = () => { const g = groups[Number(b.dataset.gi)]; const it = g && g.items.find(x => x.id === b.dataset.did); if (it) openEditDebtModal(it); });
    document.querySelectorAll('.v36-ddel').forEach(b => b.onclick = async () => {
      if (!confirm('\u062d\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0633\u062c\u0644\u061f')) return;
      try { await api('/api/admin/debts/' + encodeURIComponent(b.dataset.ddel), 'DELETE'); toast('\u062a\u0645 \u0627\u0644\u062d\u0630\u0641'); refreshAdmin(); } catch (e) { toast(e.message, true); }
    });
  }

  document.addEventListener('click', function (e) {
    const btn = e.target && e.target.closest('button');
    if (btn && (btn.textContent.includes('\u0641\u062a\u062d \u0627\u0644\u062f\u0641\u062a\u0631') || btn.textContent.includes('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646')) && btn.dataset && btn.dataset.go === 'customers') {
      e.preventDefault();
      e.stopPropagation();
      const sideBtn = Array.from(document.querySelectorAll('aside button, nav button')).find(b => b.textContent.includes('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646'));
      if (sideBtn) sideBtn.click();
    }
  }, true);

  setInterval(() => mountDebtsV36(false), 350);
})();