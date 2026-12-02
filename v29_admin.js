(function () {
  const SITE_URL = 'https://abdullahjaber1452003-maker.github.io/rinawi-tech/';
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function applyStaffMode() {
    if (window.ADMIN_STATE?.role !== 'staff') return;
    document.querySelectorAll('[data-tab="analytics"],[data-tab="settings"]').forEach(el => el.style.display = 'none');
    if (!document.getElementById('staffModeBadge')) {
      const b = document.createElement('div');
      b.id = 'staffModeBadge';
      b.className = 'fixed bottom-3 left-3 z-50 px-3 py-1.5 rounded-full bg-amber-600 text-white text-xs font-black shadow-lg';
      b.textContent = 'ðŸ‘¤ ÙˆØ¶Ø¹ Ø§Ù„ÙƒØ§Ø´ÙŠØ±: ' + (window.ADMIN_STATE.staffName || 'Ù…ÙˆØ¸Ù');
      document.body.appendChild(b);
    }
  }

  function injectToolbar() {
    if (document.getElementById('v29AdminBar')) return;
    const bar = document.createElement('div');
    bar.id = 'v29AdminBar';
    bar.className = 'max-w-7xl mx-auto px-3 sm:px-6 pt-3 flex flex-wrap items-center gap-2';
    bar.innerHTML = `
      <button type="button" id="v29ScanBtn" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm">ðŸ“· Ù…Ø³Ø­ ÙƒØ§Ø±Øª Ø²Ø¨ÙˆÙ† (QR)</button>
      <button type="button" id="v29SegBtn" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-black">ðŸ‘¥ Ø´Ø±Ø§Ø¦Ø­ Ø§Ù„Ø²Ø¨Ø§Ø¦Ù† ÙˆØ­Ù…Ù„Ø§Øª</button>
      <button type="button" id="v29StandBtn" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black">ðŸ–¨ï¸ Ø³ØªØ§Ù†Ø¯ Ø§Ù„ÙƒØ§ÙˆÙ†ØªØ± (QR + NFC)</button>
      <button type="button" id="v29ContentBtn" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black">â­ Ø§Ù„ØªÙ‚ÙŠÙŠÙ…Ø§Øª ÙˆØ§Ù„Ù…Ø¹Ø±Ø¶ ÙˆØ§Ù„Ø¨Ø§Ù‚Ø§Øª</button>
      <button type="button" id="v29CfgBtn" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black">ðŸ“ Ø§Ù„Ù…ÙˆÙ‚Ø¹ ÙˆØ§Ù„Ø£Ø®ØªØ§Ù… ÙˆØ§Ù„ÙƒØ§Ø´ÙŠØ±</button>
    `;
    const main = document.querySelector('main') || document.body;
    main.parentNode.insertBefore(bar, main);

    document.getElementById('v29ScanBtn').onclick = openScannerModal;
    document.getElementById('v29SegBtn').onclick = openSegmentsModal;
    document.getElementById('v29StandBtn').onclick = openCounterStandModal;
    document.getElementById('v29ContentBtn').onclick = openContentModal;
    document.getElementById('v29CfgBtn').onclick = openV29SettingsModal;
  }

  function openQuickCounterForPhone(rawCode) {
    const phone = String(rawCode || '').replace(/^RINAWI:/i, '').replace(/[^\d]/g, '');
    const cust = (window.ADMIN_STATE?.customers || []).find(c => c.phone === phone || c.phone.endsWith(phone));
    if (!cust) return showToast('Ù„Ù… ÙŠØªÙ… Ø§Ù„Ø¹Ø«ÙˆØ± Ø¹Ù„Ù‰ Ø²Ø¨ÙˆÙ† Ø¨Ù‡Ø°Ø§ Ø§Ù„Ø±Ù‚Ù…: ' + phone, 'error');
    const target = Number(window.ADMIN_STATE?.settings?.stamps?.target) || 5;
    const stamps = Number(cust.stamps) || 0;
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-1">âš¡ Ø§Ù„ÙƒØ§ÙˆÙ†ØªØ± Ø§Ù„Ø³Ø±ÙŠØ¹ â€” ${esc(cust.name)}</h3>
      <p class="text-xs text-slate-500 mb-3">${esc(cust.phone)} â€¢ Ø§Ù„Ø±ØµÙŠØ¯: <b class="text-emerald-700">$${Number(cust.balance || 0).toFixed(2)}</b> â€¢ Ø§Ù„Ø£Ø®ØªØ§Ù…: <b>${stamps}/${target}</b></p>
      <div class="grid grid-cols-2 gap-2 mb-3">
        <button type="button" id="qcAddStamp" class="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">â­ +1 Ø®ØªÙ… Ø§Ù„Ø¢Ù†</button>
        <button type="button" id="qcRedeemStamp" class="py-2.5 rounded-xl ${stamps >= target ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'bg-slate-100 text-slate-400'} text-xs font-black">ðŸŽ ØµØ±Ù Ù‡Ø¯ÙŠØ© Ø§Ù„Ø£Ø®ØªØ§Ù…</button>
      </div>
      <form id="qcInvForm" class="space-y-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <p class="text-xs font-black text-slate-700">ØªØ³Ø¬ÙŠÙ„ ÙØ§ØªÙˆØ±Ø© Ø³Ø±ÙŠØ¹Ø© + ÙƒØ§Ø´ Ø¨Ø§Ùƒ</p>
        <input id="qcInvAmt" type="text" inputmode="decimal" required placeholder="Ù…Ø¨Ù„Øº Ø§Ù„ÙØ§ØªÙˆØ±Ø© $" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-black" />
        <input id="qcInvTitle" type="text" placeholder="Ø§Ù„ÙˆØµÙ (Ù…Ø«Ø§Ù„: Ø¥ÙƒØ³Ø³ÙˆØ§Ø±Ø§Øª Ø£Ùˆ ØµÙŠØ§Ù†Ø©)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs" />
        <button type="submit" class="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black">ØªØ³Ø¬ÙŠÙ„ Ø§Ù„ÙØ§ØªÙˆØ±Ø© âœ“</button>
      </form>
    `);
    document.getElementById('qcAddStamp').onclick = async () => {
      try { await adminApi('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { delta: 1 }); showToast('ØªÙ…Øª Ø¥Ø¶Ø§ÙØ© +1 Ø®ØªÙ… ÙˆØ¥Ø´Ø¹Ø§Ø± Ø§Ù„Ø²Ø¨ÙˆÙ† â­'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
    document.getElementById('qcRedeemStamp').onclick = async () => {
      if (stamps < target) return showToast('Ø§Ù„Ø£Ø®ØªØ§Ù… Ù„Ù… ØªÙƒØªÙ…Ù„ Ø¨Ø¹Ø¯', 'error');
      try { await adminApi('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { redeem: true }); showToast('ØªÙ… ØµØ±Ù Ù‡Ø¯ÙŠØ© Ø§Ù„Ø£Ø®ØªØ§Ù… ðŸŽ'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
    document.getElementById('qcInvForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const amount = parseDec(document.getElementById('qcInvAmt').value);
      const title = document.getElementById('qcInvTitle').value.trim();
      if (amount <= 0) return showToast('Ø£Ø¯Ø®Ù„ Ù…Ø¨Ù„ØºØ§Ù‹ ØµØ­ÙŠØ­Ø§Ù‹', 'error');
      try { await adminApi('/api/admin/invoices', 'POST', { phone: cust.phone, amount, title }); showToast('ØªÙ… ØªØ³Ø¬ÙŠÙ„ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙˆØ¥Ø¶Ø§ÙØ© Ø§Ù„ÙƒØ§Ø´ Ø¨Ø§Ùƒ âœ“'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
  }

  async function openScannerModal() {
    let stream = null, active = true;
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-2">ðŸ“· Ù…Ø³Ø­ ÙƒØ§Ø±Øª Ø§Ù„Ø²Ø¨ÙˆÙ† (QR)</h3>
      <video id="v29QrVid" autoplay playsinline class="w-full h-56 bg-slate-900 rounded-2xl object-cover mb-2"></video>
      <p id="v29QrHint" class="text-[11px] text-slate-500 mb-2 text-center">ÙˆØ¬Ù‘Ù‡ Ø§Ù„ÙƒØ§Ù…ÙŠØ±Ø§ Ù†Ø­Ùˆ ÙƒÙˆØ¯ QR ÙÙŠ Ø¨Ø·Ø§Ù‚Ø© Ø§Ù„Ø²Ø¨ÙˆÙ† Ø£Ùˆ Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù…Ù‡ ÙŠØ¯ÙˆÙŠØ§Ù‹:</p>
      <div class="flex gap-2">
        <input id="v29ManualPh" type="text" placeholder="Ø±Ù‚Ù… Ø§Ù„Ø²Ø¨ÙˆÙ† (Ù…Ø«Ø§Ù„: 71906604)" class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="button" id="v29ManualGo" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black">ÙØªØ­</button>
      </div>
    `);
    const stopCam = () => { active = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
    document.getElementById('v29ManualGo').onclick = () => { stopCam(); openQuickCounterForPhone(document.getElementById('v29ManualPh').value); };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const vid = document.getElementById('v29QrVid');
      if (vid) vid.srcObject = stream;
      if ('BarcodeDetector' in window) {
        const det = new BarcodeDetector({ formats: ['qr_code'] });
        const tick = async () => {
          if (!active || !document.getElementById('v29QrVid')) return stopCam();
          try {
            const codes = await det.detect(vid);
            if (codes.length && codes[0].rawValue) { stopCam(); return openQuickCounterForPhone(codes[0].rawValue); }
          } catch {}
          setTimeout(tick, 350);
        };
        tick();
      } else {
        const h = document.getElementById('v29QrHint');
        if (h) h.textContent = 'Ù…ØªØµÙØ­Ùƒ Ù„Ø§ ÙŠØ¯Ø¹Ù… Ø§Ù„Ù‚Ø±Ø§Ø¡Ø© Ø§Ù„ØªÙ„Ù‚Ø§Ø¦ÙŠØ© Ù„Ù„ÙƒØ§Ù…ÙŠØ±Ø§ â€” ÙŠÙ…ÙƒÙ†Ùƒ ÙƒØªØ§Ø¨Ø© Ø§Ù„Ø±Ù‚Ù… Ø£Ø¯Ù†Ø§Ù‡ Ù…Ø¨Ø§Ø´Ø±Ø©.';
      }
    } catch {
      const h = document.getElementById('v29QrHint');
      if (h) h.textContent = 'ØªØ¹Ø°Ø± ÙØªØ­ Ø§Ù„ÙƒØ§Ù…ÙŠØ±Ø§ â€” Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… Ø§Ù„Ø²Ø¨ÙˆÙ† Ù…Ø¨Ø§Ø´Ø±Ø© Ø£Ø¯Ù†Ø§Ù‡:';
    }
  }

  function openSegmentsModal() {
    const db = window.ADMIN_STATE || {};
    const custs = db.customers || [];
    const txs = db.transactions || [];
    const minRed = Number(db.settings?.loyalty?.minRedeemUsd) || 10;
    const now = Date.now(), curMonth = new Date().toISOString().slice(5, 7);
    const byPh = {};
    txs.forEach(t => {
      if (!t.customerPhone) return;
      if (!byPh[t.customerPhone]) byPh[t.customerPhone] = { count: 0, last: '' };
      if ((Number(t.invoiceAmount) || 0) > 0) byPh[t.customerPhone].count += 1;
      if (t.date && t.date > byPh[t.customerPhone].last) byPh[t.customerPhone].last = t.date;
    });
    const segs = {
      new: custs.filter(c => c.joinedAt && ((now - new Date(c.joinedAt + 'T00:00:00Z').getTime()) / 86400000) <= 14),
      repeat: custs.filter(c => (byPh[c.phone]?.count || 0) >= 2),
      near: custs.filter(c => (Number(c.balance) || 0) >= Math.max(1, minRed - 3) && (Number(c.balance) || 0) < minRed),
      absent: custs.filter(c => { const d = byPh[c.phone]?.last || c.joinedAt; return d && ((now - new Date(d + 'T00:00:00Z').getTime()) / 86400000) >= 30; }),
      bday: custs.filter(c => c.birthday && String(c.birthday).slice(5, 7) === curMonth),
    };
    const labels = { new: 'âœ¨ Ø¬Ø¯Ø§Ø¯ (14 ÙŠÙˆÙ…)', repeat: 'ðŸ”„ Ù…ØªÙƒØ±Ø±ÙŠÙ† (2+)', near: 'ðŸŽ¯ Ù‚Ø±Ù‘Ø¨ÙˆØ§ Ù…Ù† Ø§Ù„Ù‡Ø¯ÙŠØ©', absent: 'â° ØºØ§ÙŠØ¨ÙŠÙ† (+30 ÙŠÙˆÙ…)', bday: 'ðŸŽ‚ Ø£Ø¹ÙŠØ§Ø¯ Ù…ÙŠÙ„Ø§Ø¯ Ø§Ù„Ø´Ù‡Ø±' };
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-2">ðŸ‘¥ Ø´Ø±Ø§Ø¦Ø­ Ø§Ù„Ø²Ø¨Ø§Ø¦Ù† Ø§Ù„ØªÙ„Ù‚Ø§Ø¦ÙŠØ© + Ø­Ù…Ù„Ø© Ø³Ø±ÙŠØ¹Ø©</h3>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3 text-xs">
        ${Object.keys(segs).map(k => `<button type="button" data-seg="${k}" class="seg-pick-btn p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 font-black text-right">${labels[k]}<span class="block text-indigo-700 text-sm">${segs[k].length} Ø²Ø¨ÙˆÙ†</span></button>`).join('')}
      </div>
      <form id="segCampForm" class="space-y-2 bg-indigo-50/60 p-3 rounded-2xl border border-indigo-100">
        <input type="hidden" id="segKeyIn" value="absent" />
        <p id="segSelectedLbl" class="text-xs font-black text-indigo-900">Ø§Ù„Ø´Ø±ÙŠØ­Ø© Ø§Ù„Ù…Ø®ØªØ§Ø±Ø©: â° ØºØ§ÙŠØ¨ÙŠÙ† (${segs.absent.length})</p>
        <input id="segTitleIn" type="text" required placeholder="Ø¹Ù†ÙˆØ§Ù† Ø§Ù„Ø¥Ø´Ø¹Ø§Ø± (Ù…Ø«Ø§Ù„: Ø§Ø´ØªÙ‚Ù†Ø§Ù„Ùƒ ÙÙŠ Rinawi Tech!)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <textarea id="segBodyIn" rows="2" required placeholder="Ù†Øµ Ø§Ù„Ø±Ø³Ø§Ù„Ø© (Ø§ÙƒØªØ¨ {name} Ù„ÙˆØ¶Ø¹ Ø§Ø³Ù… ÙƒÙ„ Ø²Ø¨ÙˆÙ† ØªÙ„Ù‚Ø§Ø¦ÙŠØ§Ù‹)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs">Ø£Ù‡Ù„Ø§Ù‹ {name}! Ø´Ø±Ù‘ÙÙ†Ø§ Ø¨Ø²ÙŠØ§Ø±Ø© Ø§Ù„ÙŠÙˆÙ… ÙˆØ§Ø³ØªÙØ¯ Ù…Ù† Ø¹Ø±ÙˆØ¶ Rinawi Tech.</textarea>
        <button type="submit" class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">ðŸ“¢ Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø¥Ø´Ø¹Ø§Ø± Ù„Ù‡Ø°Ù‡ Ø§Ù„Ø´Ø±ÙŠØ­Ø©</button>
      </form>
    `);
    document.querySelectorAll('.seg-pick-btn').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.seg;
        document.getElementById('segKeyIn').value = k;
        document.getElementById('segSelectedLbl').textContent = `Ø§Ù„Ø´Ø±ÙŠØ­Ø© Ø§Ù„Ù…Ø®ØªØ§Ø±Ø©: ${labels[k]} (${segs[k].length})`;
      };
    });
    document.getElementById('segCampForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const k = document.getElementById('segKeyIn').value;
      const phones = (segs[k] || []).map(c => c.phone);
      if (!phones.length) return showToast('Ù„Ø§ ÙŠÙˆØ¬Ø¯ Ø²Ø¨Ø§Ø¦Ù† ÙÙŠ Ù‡Ø°Ù‡ Ø§Ù„Ø´Ø±ÙŠØ­Ø© Ø­Ø§Ù„ÙŠØ§Ù‹', 'error');
      try {
        const r = await adminApi('/api/admin/notifications/segment', 'POST', { phones, title: document.getElementById('segTitleIn').value, body: document.getElementById('segBodyIn').value });
        showToast(`ØªÙ… Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø­Ù…Ù„Ø© Ø¥Ù„Ù‰ ${r.sent} Ø²Ø¨ÙˆÙ† âœ“`);
        closeModal();
      } catch (e) { showToast(e.message, 'error'); }
    };
  }

  function openCounterStandModal() {
    const s = window.ADMIN_STATE?.settings || {};
    const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(SITE_URL);
    openModal(`
      <div id="printableStand" class="text-center space-y-3 p-4 rounded-3xl bg-gradient-to-b from-slate-900 to-blue-950 text-white">
        <div class="text-xs font-bold tracking-widest text-sky-300">RINAWI TECH VIP</div>
        <h3 class="font-black text-xl">Ø§Ù…Ø³Ø­ Ø§Ù„ÙƒÙˆØ¯ Ø£Ùˆ Ù‚Ø±Ù‘Ø¨ Ù…ÙˆØ¨Ø§ÙŠÙ„Ùƒ ðŸ“±</h3>
        <p class="text-xs text-slate-300">ÙØ¹Ù‘Ù„ ÙƒØ§Ø±Øª Ø§Ù„ÙˆÙ„Ø§Ø¡ Ø¨Ø«ÙˆØ§Ù†Ù â€¢ Ø§Ø¬Ù…Ø¹ ÙƒØ§Ø´ Ø¨Ø§Ùƒ ÙˆØ£Ø®ØªØ§Ù… â€¢ ØªØ§Ø¨Ø¹ ØµÙŠØ§Ù†ØªÙƒ</p>
        <div class="bg-white p-3 rounded-2xl inline-block"><img src="${qrUrl}" alt="QR" class="w-44 h-44" /></div>
        <div class="text-xs text-sky-200">Whish Money: <b>${esc(s.whishNumber || '76426252')}</b> â€¢ WhatsApp: <b>${esc(s.whatsappNumber || '96171906604')}</b></div>
      </div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button type="button" onclick="window.print()" class="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black">ðŸ–¨ï¸ Ø·Ø¨Ø§Ø¹Ø© Ø§Ù„Ø³ØªØ§Ù†Ø¯</button>
        <button type="button" onclick="navigator.clipboard.writeText('${SITE_URL}');showToast('ØªÙ… Ù†Ø³Ø® Ø§Ù„Ø±Ø§Ø¨Ø· Ù„Ø¨Ø±Ù…Ø¬Ø© Ø³ØªÙŠÙƒØ± NFC âœ“')" class="flex-1 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-black">ðŸ“¡ Ù†Ø³Ø® Ø±Ø§Ø¨Ø· NFC</button>
      </div>
    `);
  }

  function openContentModal() {
    const db = window.ADMIN_STATE || {};
    const revs = db.reviews || [], gal = db.gallery || [], bnds = db.bundles || [];
    openModal(`
      <div class="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
        <div>
          <h4 class="font-black text-sm text-slate-900 mb-2">â­ ØªÙ‚ÙŠÙŠÙ…Ø§Øª Ø§Ù„Ø²Ø¨Ø§Ø¦Ù† (${revs.length})</h4>
          <div class="space-y-1.5">${revs.length ? revs.map(r => `<div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border">
            <div><b>${esc(r.customerName)}</b> (${'â˜…'.repeat(r.rating)}) â€” ${esc(r.comment)}</div>
            <div class="flex gap-1 shrink-0">
              <button type="button" data-revok="${esc(r.id)}" data-val="${r.approved ? '0' : '1'}" class="v29-rev-toggle px-2 py-1 rounded-lg ${r.approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'} font-bold">${r.approved ? 'Ù…Ù†Ø´ÙˆØ± âœ“' : 'Ù…ÙˆØ§ÙÙ‚Ø©'}</button>
              <button type="button" data-revdel="${esc(r.id)}" class="v29-rev-del px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">âœ•</button>
            </div>
          </div>`).join('') : '<p class="text-slate-400">Ù„Ø§ ØªÙˆØ¬Ø¯ ØªÙ‚ÙŠÙŠÙ…Ø§Øª Ø¨Ø¹Ø¯.</p>'}</div>
        </div>
        <div class="border-t pt-3">
          <h4 class="font-black text-sm text-slate-900 mb-2">ðŸŽ Ø¨Ø§Ù‚Ø§Øª Ø§Ù„ØªÙˆÙÙŠØ± (${bnds.length})</h4>
          <form id="v29BndForm" class="grid grid-cols-2 gap-1.5 mb-2">
            <input id="bndName" required placeholder="Ø§Ø³Ù… Ø§Ù„Ø¨Ø§Ù‚Ø© (Ù…Ø«Ø§Ù„: Ø¨Ø§Ù‚Ø© Ø­Ù…Ø§ÙŠØ©)" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
            <input id="bndItems" required placeholder="Ù…Ø­ØªÙˆÙŠØ§Øª Ø§Ù„Ø¨Ø§Ù‚Ø© (ÙƒÙØ± + Ø³ÙƒØ±ÙŠÙ† + Ø¹Ø¯Ø³Ø§Øª)" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
            <input id="bndPrice" required placeholder="Ø³Ø¹Ø± Ø§Ù„Ø¨Ø§Ù‚Ø© $" class="border rounded-xl px-2.5 py-1.5" />
            <input id="bndOld" placeholder="Ø§Ù„Ø³Ø¹Ø± Ù‚Ø¨Ù„ Ø§Ù„Ø®ØµÙ… $" class="border rounded-xl px-2.5 py-1.5" />
            <button type="submit" class="col-span-2 py-1.5 rounded-xl bg-blue-600 text-white font-black">+ Ø¥Ø¶Ø§ÙØ© Ø¨Ø§Ù‚Ø©</button>
          </form>
          <div class="space-y-1">${bnds.map(b => `<div class="flex justify-between p-2 rounded-xl bg-blue-50/50"><span><b>${esc(b.name)}</b> ($${b.price})</span><button type="button" data-bnddel="${esc(b.id)}" class="v29-bnd-del text-rose-600 font-bold">Ø­Ø°Ù</button></div>`).join('')}</div>
        </div>
        <div class="border-t pt-3">
          <h4 class="font-black text-sm text-slate-900 mb-2">ðŸ“¸ Ù…Ø¹Ø±Ø¶ Ø£Ø¹Ù…Ø§Ù„ Ø§Ù„ØµÙŠØ§Ù†Ø© (${gal.length})</h4>
          <form id="v29GalForm" class="space-y-1.5 mb-2">
            <input id="galTitle" required placeholder="Ø¹Ù†ÙˆØ§Ù† Ø§Ù„Ø¹Ù…Ù„ (Ù…Ø«Ø§Ù„: ØªØ¨Ø¯ÙŠÙ„ Ø´Ø§Ø´Ø© iPhone 14 Pro)" class="w-full border rounded-xl px-2.5 py-1.5" />
            <input id="galCap" placeholder="ÙˆØµÙ Ù…Ø®ØªØµØ± (Ø§Ø®ØªÙŠØ§Ø±ÙŠ)" class="w-full border rounded-xl px-2.5 py-1.5" />
            <input id="galFile" type="file" accept="image/*" required class="w-full text-[11px]" />
            <button type="submit" class="w-full py-1.5 rounded-xl bg-emerald-600 text-white font-black">+ Ø±ÙØ¹ ØµÙˆØ±Ø© Ù„Ù„Ù…Ø¹Ø±Ø¶</button>
          </form>
          <div class="flex gap-2 overflow-x-auto">${gal.map(g => `<div class="w-24 shrink-0 text-center"><img src="${esc(g.image)}" class="w-24 h-16 object-cover rounded-lg border" /><button type="button" data-galdel="${esc(g.id)}" class="v29-gal-del text-[10px] text-rose-600 font-bold">Ø­Ø°Ù</button></div>`).join('')}</div>
        </div>
      </div>
    `);
    document.querySelectorAll('.v29-rev-toggle').forEach(b => b.onclick = async () => { await adminApi('/api/admin/reviews/' + encodeURIComponent(b.dataset.revok), 'PATCH', { approved: b.dataset.val === '1' }); await loadAdminState(true); openContentModal(); });
    document.querySelectorAll('.v29-rev-del').forEach(b => b.onclick = async () => { await adminApi('/api/admin/reviews/' + encodeURIComponent(b.dataset.revdel), 'DELETE'); await loadAdminState(true); openContentModal(); });
    document.querySelectorAll('.v29-bnd-del').forEach(b => b.onclick = async () => { await adminApi('/api/admin/bundles/' + encodeURIComponent(b.dataset.bnddel), 'DELETE'); await loadAdminState(true); openContentModal(); });
    document.querySelectorAll('.v29-gal-del').forEach(b => b.onclick = async () => { await adminApi('/api/admin/gallery/' + encodeURIComponent(b.dataset.galdel), 'DELETE'); await loadAdminState(true); openContentModal(); });
    document.getElementById('v29BndForm').onsubmit = async (ev) => {
      ev.preventDefault();
      await adminApi('/api/admin/bundles', 'POST', { name: document.getElementById('bndName').value, itemsText: document.getElementById('bndItems').value, price: parseDec(document.getElementById('bndPrice').value), oldPrice: parseDec(document.getElementById('bndOld').value) });
      showToast('ØªÙ…Øª Ø¥Ø¶Ø§ÙØ© Ø§Ù„Ø¨Ø§Ù‚Ø© âœ“'); await loadAdminState(true); openContentModal();
    };
    document.getElementById('v29GalForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const file = document.getElementById('galFile').files[0];
      if (!file) return;
      const img = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => {
          const im = new Image();
          im.onload = () => {
            const c = document.createElement('canvas'); const max = 640; const sc = Math.min(1, max / im.width);
            c.width = im.width * sc; c.height = im.height * sc;
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.72));
          };
          im.onerror = rej; im.src = r.result;
        };
        r.readAsDataURL(file);
      });
      await adminApi('/api/admin/gallery', 'POST', { title: document.getElementById('galTitle').value, caption: document.getElementById('galCap').value, image: img });
      showToast('ØªÙ… Ø±ÙØ¹ Ø§Ù„ØµÙˆØ±Ø© Ù„Ù„Ù…Ø¹Ø±Ø¶ âœ“'); await loadAdminState(true); openContentModal();
    };
  }

  function openV29SettingsModal() {
    if (window.ADMIN_STATE?.role === 'staff') return showToast('Ù…ØªØ§Ø­ Ù„Ù„Ù…Ø¯ÙŠØ± ÙÙ‚Ø·', 'error');
    const s = window.ADMIN_STATE?.settings || {};
    const st = s.stamps || { enabled: true, target: 5, rewardText: 'Ø³ÙƒØ±ÙŠÙ† Ø­Ù…Ø§ÙŠØ© Ù…Ø¬Ø§Ù†ÙŠ Ø£Ùˆ Ø®ØµÙ… $3' };
    const loc = s.location || { enabled: false, lat: '', lng: '', radiusMeters: 500, mapsUrl: '', welcomeMsg: '' };
    const staff = s.staffPins || [];
    openModal(`
      <form id="v29CfgForm" class="space-y-3 max-h-[75vh] overflow-y-auto pr-1 text-xs">
        <h3 class="font-black text-base text-slate-900">âš™ï¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ø§Ù„Ø£Ø®ØªØ§Ù… ÙˆØ§Ù„Ù…ÙˆÙ‚Ø¹ ÙˆØµÙ„Ø§Ø­ÙŠØ§Øª Ø§Ù„ÙƒØ§Ø´ÙŠØ±</h3>
        <div class="bg-slate-50 p-3 rounded-2xl border space-y-2">
          <b class="text-emerald-800">â­ ÙƒØ§Ø±Øª Ø§Ù„Ø£Ø®ØªØ§Ù…</b>
          <div class="grid grid-cols-3 gap-2">
            <input id="cfgStTarget" type="number" min="2" max="20" value="${st.target || 5}" class="bg-white border rounded-xl px-2.5 py-1.5 font-bold" />
            <input id="cfgStReward" type="text" value="${esc(st.rewardText || '')}" placeholder="Ø§Ù„Ù‡Ø¯ÙŠØ©" class="col-span-2 bg-white border rounded-xl px-2.5 py-1.5" />
          </div>
        </div>
        <div class="bg-blue-50/60 p-3 rounded-2xl border border-blue-100 space-y-2">
          <div class="flex items-center justify-between"><b class="text-blue-900">ðŸ“ Ø¥Ø­Ø¯Ø§Ø«ÙŠØ§Øª Ø§Ù„Ù…Ø­Ù„ ÙˆØ§Ù„ØªØ±Ø­ÙŠØ¨ Ø¹Ù†Ø¯ Ø§Ù„Ù‚Ø±Ø¨</b><button type="button" id="cfgGetGps" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold">ØªØ­Ø¯ÙŠØ¯ Ù…ÙˆÙ‚Ø¹ÙŠ Ø§Ù„Ø¢Ù†</button></div>
          <label class="inline-flex items-center gap-1.5 font-bold"><input id="cfgLocEn" type="checkbox" ${loc.enabled ? 'checked' : ''} /> ØªÙØ¹ÙŠÙ„ Ø§Ù„ØªØ±Ø­ÙŠØ¨ Ø§Ù„Ø°ÙƒÙŠ Ø¹Ù†Ø¯ Ø§Ù„Ù‚Ø±Ø¨ Ù…Ù† Ø§Ù„Ù…Ø­Ù„</label>
          <div class="grid grid-cols-3 gap-1.5">
            <input id="cfgLat" value="${esc(loc.lat || '')}" placeholder="Lat (Ø®Ø· Ø§Ù„Ø¹Ø±Ø¶)" class="bg-white border rounded-xl px-2 py-1.5" />
            <input id="cfgLng" value="${esc(loc.lng || '')}" placeholder="Lng (Ø®Ø· Ø§Ù„Ø·ÙˆÙ„)" class="bg-white border rounded-xl px-2 py-1.5" />
            <input id="cfgRad" type="number" value="${loc.radiusMeters || 500}" placeholder="Ø§Ù„Ù…Ø³Ø§ÙØ© (Ù…ØªØ±)" class="bg-white border rounded-xl px-2 py-1.5" />
          </div>
          <input id="cfgMaps" value="${esc(loc.mapsUrl || '')}" placeholder="Ø±Ø§Ø¨Ø· Google Maps Ù„Ù…Ø­Ù„Ùƒ" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
          <input id="cfgMsg" value="${esc(loc.welcomeMsg || '')}" placeholder="Ø±Ø³Ø§Ù„Ø© Ø§Ù„ØªØ±Ø­ÙŠØ¨ Ø¹Ù†Ø¯ Ø§Ù„Ù‚Ø±Ø¨" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
        </div>
        <div class="bg-amber-50/60 p-3 rounded-2xl border border-amber-200 space-y-2">
          <b class="text-amber-900">ðŸ”‘ Ø­Ø³Ø§Ø¨Ø§Øª Ø§Ù„ÙƒØ§Ø´ÙŠØ± / Ø§Ù„Ù…ÙˆØ¸ÙÙŠÙ† (Ø³Ø·Ø± Ù„ÙƒÙ„ Ù…ÙˆØ¸Ù: Ø§Ù„Ø§Ø³Ù…:Ø§Ù„Ø±Ù…Ø²)</b>
          <textarea id="cfgStaff" rows="2" placeholder="Ø£Ø­Ù…Ø¯:4455&#10;ÙƒØ±ÙŠÙ…:7788" class="w-full bg-white border rounded-xl px-2.5 py-1.5">${esc(staff.map(x => `${x.name}:${x.pin}`).join('\n'))}</textarea>
          <p class="text-[10px] text-amber-800">Ø§Ù„ÙƒØ§Ø´ÙŠØ± ÙŠØ±Ù‰ Ø§Ù„Ø²Ø¨Ø§Ø¦Ù† ÙˆØ§Ù„Ø·Ù„Ø¨Ø§Øª ÙˆØ§Ù„ØµÙŠØ§Ù†Ø© ÙˆÙ…Ø§Ø³Ø­ QR ÙÙ‚Ø·ØŒ ÙˆÙ„Ø§ ÙŠØ±Ù‰ Ø§Ù„Ø£Ø±Ø¨Ø§Ø­ Ø£Ùˆ Ø±Ø£Ø³ Ø§Ù„Ù…Ø§Ù„ Ø£Ùˆ Ø§Ù„Ø­Ø°Ù.</p>
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white font-black">Ø­ÙØ¸ ÙƒÙ„ Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª âœ“</button>
      </form>
    `);
    document.getElementById('cfgGetGps').onclick = () => {
      if (!navigator.geolocation) return showToast('Ø§Ù„Ù…ØªØµÙØ­ Ù„Ø§ ÙŠØ¯Ø¹Ù… GPS', 'error');
      navigator.geolocation.getCurrentPosition(p => {
        const lat = p.coords.latitude.toFixed(6), lng = p.coords.longitude.toFixed(6);
        document.getElementById('cfgLat').value = lat;
        document.getElementById('cfgLng').value = lng;
        if (!document.getElementById('cfgMaps').value) document.getElementById('cfgMaps').value = `https://maps.google.com/?q=${lat},${lng}`;
        showToast('ØªÙ… Ø§Ù„ØªÙ‚Ø§Ø· Ø¥Ø­Ø¯Ø§Ø«ÙŠØ§Øª Ù…Ø­Ù„Ùƒ Ø¨Ù†Ø¬Ø§Ø­ ðŸ“');
      }, () => showToast('ÙŠØ±Ø¬Ù‰ Ø§Ù„Ø³Ù…Ø§Ø­ Ø¨Ø¥Ø°Ù† Ø§Ù„Ù…ÙˆÙ‚Ø¹ ÙÙŠ Ø§Ù„Ù…ØªØµÙØ­', 'error'));
    };
    document.getElementById('v29CfgForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const staffPins = document.getElementById('cfgStaff').value.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => {
        const [name, pin] = l.split(/[:\-=]/).map(x => x.trim());
        return (name && pin && pin.length >= 4) ? { name, pin, active: true } : null;
      }).filter(Boolean);
      await adminApi('/api/admin/settings', 'PUT', {
        stamps: { enabled: true, target: Number(document.getElementById('cfgStTarget').value) || 5, rewardText: document.getElementById('cfgStReward').value.trim() },
        location: {
          enabled: document.getElementById('cfgLocEn').checked,
          lat: document.getElementById('cfgLat').value.trim(),
          lng: document.getElementById('cfgLng').value.trim(),
          radiusMeters: Number(document.getElementById('cfgRad').value) || 500,
          mapsUrl: document.getElementById('cfgMaps').value.trim(),
          welcomeMsg: document.getElementById('cfgMsg').value.trim(),
        },
        staffPins,
      });
      showToast('ØªÙ… Ø­ÙØ¸ Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª v29 Ø¨Ù†Ø¬Ø§Ø­ âœ“');
      closeModal();
      await loadAdminState(true);
    };
  }

  const iv = setInterval(() => {
    if (window.ADMIN_STATE && document.querySelector('main')) {
      injectToolbar();
      applyStaffMode();
      clearInterval(iv);
    }
  }, 600);
})();