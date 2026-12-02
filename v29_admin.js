(function () {
  const SITE_URL = 'https://abdullahjaber1452003-maker.github.io/rinawi-tech/';
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function applyStaffMode() {
    if ((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.role !== 'staff') return;
    document.querySelectorAll('[data-tab="analytics"],[data-tab="settings"]').forEach(el => el.style.display = 'none');
    if (!document.getElementById('staffModeBadge')) {
      const b = document.createElement('div');
      b.id = 'staffModeBadge';
      b.className = 'fixed bottom-3 left-3 z-50 px-3 py-1.5 rounded-full bg-amber-600 text-white text-xs font-black shadow-lg';
      b.textContent = '👤 وضع الكاشير: ' + ((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE).staffName || 'موظف');
      document.body.appendChild(b);
    }
  }

  function injectToolbar() {
    if (document.getElementById('v29AdminBar')) return;
    const bar = document.createElement('div');
    bar.id = 'v29AdminBar';
    bar.className = 'max-w-7xl mx-auto px-3 sm:px-6 pt-3 flex flex-wrap items-center gap-2';
    bar.innerHTML = `
      <button type="button" id="v29ScanBtn" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm">📷 مسح كارت زبون (QR)</button>
      <button type="button" id="v29SegBtn" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-black">👥 شرائح الزبائن وحملات</button>
      <button type="button" id="v29StandBtn" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black">🖨️ ستاند الكاونتر (QR + NFC)</button>
      <button type="button" id="v29ContentBtn" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black">⭐ التقييمات والمعرض والباقات</button>
      <button type="button" id="v29CfgBtn" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black">📍 الموقع والأختام والكاشير</button>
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
    const cust = ((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.customers || []).find(c => c.phone === phone || c.phone.endsWith(phone));
    if (!cust) return showToast('لم يتم العثور على زبون بهذا الرقم: ' + phone, 'error');
    const target = Number((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.settings?.stamps?.target) || 5;
    const stamps = Number(cust.stamps) || 0;
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-1">⚡ الكاونتر السريع — ${esc(cust.name)}</h3>
      <p class="text-xs text-slate-500 mb-3">${esc(cust.phone)} • الرصيد: <b class="text-emerald-700">$${Number(cust.balance || 0).toFixed(2)}</b> • الأختام: <b>${stamps}/${target}</b></p>
      <div class="grid grid-cols-2 gap-2 mb-3">
        <button type="button" id="qcAddStamp" class="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">⭐ +1 ختم الآن</button>
        <button type="button" id="qcRedeemStamp" class="py-2.5 rounded-xl ${stamps >= target ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'bg-slate-100 text-slate-400'} text-xs font-black">🎁 صرف هدية الأختام</button>
      </div>
      <form id="qcInvForm" class="space-y-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <p class="text-xs font-black text-slate-700">تسجيل فاتورة سريعة + كاش باك</p>
        <input id="qcInvAmt" type="text" inputmode="decimal" required placeholder="مبلغ الفاتورة $" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-black" />
        <input id="qcInvTitle" type="text" placeholder="الوصف (مثال: إكسسوارات أو صيانة)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs" />
        <button type="submit" class="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black">تسجيل الفاتورة ✓</button>
      </form>
    `);
    document.getElementById('qcAddStamp').onclick = async () => {
      try { await adminApi('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { delta: 1 }); showToast('تمت إضافة +1 ختم وإشعار الزبون ⭐'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
    document.getElementById('qcRedeemStamp').onclick = async () => {
      if (stamps < target) return showToast('الأختام لم تكتمل بعد', 'error');
      try { await adminApi('/api/admin/customers/' + encodeURIComponent(cust.phone) + '/stamp', 'POST', { redeem: true }); showToast('تم صرف هدية الأختام 🎁'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
    document.getElementById('qcInvForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const amount = parseDec(document.getElementById('qcInvAmt').value);
      const title = document.getElementById('qcInvTitle').value.trim();
      if (amount <= 0) return showToast('أدخل مبلغاً صحيحاً', 'error');
      try { await adminApi('/api/admin/invoices', 'POST', { phone: cust.phone, amount, title }); showToast('تم تسجيل الفاتورة وإضافة الكاش باك ✓'); closeModal(); await loadAdminState(true); } catch (e) { showToast(e.message, 'error'); }
    };
  }

  async function openScannerModal() {
    let stream = null, active = true;
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-2">📷 مسح كارت الزبون (QR)</h3>
      <video id="v29QrVid" autoplay playsinline class="w-full h-56 bg-slate-900 rounded-2xl object-cover mb-2"></video>
      <p id="v29QrHint" class="text-[11px] text-slate-500 mb-2 text-center">وجّه الكاميرا نحو كود QR في بطاقة الزبون أو أدخل رقمه يدوياً:</p>
      <div class="flex gap-2">
        <input id="v29ManualPh" type="text" placeholder="رقم الزبون (مثال: 71906604)" class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="button" id="v29ManualGo" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black">فتح</button>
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
        if (h) h.textContent = 'متصفحك لا يدعم القراءة التلقائية للكاميرا — يمكنك كتابة الرقم أدناه مباشرة.';
      }
    } catch {
      const h = document.getElementById('v29QrHint');
      if (h) h.textContent = 'تعذر فتح الكاميرا — أدخل رقم الزبون مباشرة أدناه:';
    }
  }

  function openSegmentsModal() {
    const db = (typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE) || {};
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
    const labels = { new: '✨ جداد (14 يوم)', repeat: '🔄 متكررين (2+)', near: '🎯 قرّبوا من الهدية', absent: '⏰ غايبين (+30 يوم)', bday: '🎂 أعياد ميلاد الشهر' };
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-2">👥 شرائح الزبائن التلقائية + حملة سريعة</h3>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3 text-xs">
        ${Object.keys(segs).map(k => `<button type="button" data-seg="${k}" class="seg-pick-btn p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 font-black text-right">${labels[k]}<span class="block text-indigo-700 text-sm">${segs[k].length} زبون</span></button>`).join('')}
      </div>
      <form id="segCampForm" class="space-y-2 bg-indigo-50/60 p-3 rounded-2xl border border-indigo-100">
        <input type="hidden" id="segKeyIn" value="absent" />
        <p id="segSelectedLbl" class="text-xs font-black text-indigo-900">الشريحة المختارة: ⏰ غايبين (${segs.absent.length})</p>
        <input id="segTitleIn" type="text" required placeholder="عنوان الإشعار (مثال: اشتقنالك في Rinawi Tech!)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <textarea id="segBodyIn" rows="2" required placeholder="نص الرسالة (اكتب {name} لوضع اسم كل زبون تلقائياً)" class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs">أهلاً {name}! شرّفنا بزيارة اليوم واستفد من عروض Rinawi Tech.</textarea>
        <button type="submit" class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">📢 إرسال الإشعار لهذه الشريحة</button>
      </form>
    `);
    document.querySelectorAll('.seg-pick-btn').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.seg;
        document.getElementById('segKeyIn').value = k;
        document.getElementById('segSelectedLbl').textContent = `الشريحة المختارة: ${labels[k]} (${segs[k].length})`;
      };
    });
    document.getElementById('segCampForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const k = document.getElementById('segKeyIn').value;
      const phones = (segs[k] || []).map(c => c.phone);
      if (!phones.length) return showToast('لا يوجد زبائن في هذه الشريحة حالياً', 'error');
      try {
        const r = await adminApi('/api/admin/notifications/segment', 'POST', { phones, title: document.getElementById('segTitleIn').value, body: document.getElementById('segBodyIn').value });
        showToast(`تم إرسال الحملة إلى ${r.sent} زبون ✓`);
        closeModal();
      } catch (e) { showToast(e.message, 'error'); }
    };
  }

  function openCounterStandModal() {
    const s = (typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.settings || {};
    const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(SITE_URL);
    openModal(`
      <div id="printableStand" class="text-center space-y-3 p-4 rounded-3xl bg-gradient-to-b from-slate-900 to-blue-950 text-white">
        <div class="text-xs font-bold tracking-widest text-sky-300">RINAWI TECH VIP</div>
        <h3 class="font-black text-xl">امسح الكود أو قرّب موبايلك 📱</h3>
        <p class="text-xs text-slate-300">فعّل كارت الولاء بثوانٍ • اجمع كاش باك وأختام • تابع صيانتك</p>
        <div class="bg-white p-3 rounded-2xl inline-block"><img src="${qrUrl}" alt="QR" class="w-44 h-44" /></div>
        <div class="text-xs text-sky-200">Whish Money: <b>${esc(s.whishNumber || '76426252')}</b> • WhatsApp: <b>${esc(s.whatsappNumber || '96171906604')}</b></div>
      </div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button type="button" onclick="window.print()" class="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black">🖨️ طباعة الستاند</button>
        <button type="button" onclick="navigator.clipboard.writeText('${SITE_URL}');showToast('تم نسخ الرابط لبرمجة ستيكر NFC ✓')" class="flex-1 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-black">📡 نسخ رابط NFC</button>
      </div>
    `);
  }

  function openContentModal() {
    const db = (typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE) || {};
    const revs = db.reviews || [], gal = db.gallery || [], bnds = db.bundles || [];
    openModal(`
      <div class="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
        <div>
          <h4 class="font-black text-sm text-slate-900 mb-2">⭐ تقييمات الزبائن (${revs.length})</h4>
          <div class="space-y-1.5">${revs.length ? revs.map(r => `<div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border">
            <div><b>${esc(r.customerName)}</b> (${'★'.repeat(r.rating)}) — ${esc(r.comment)}</div>
            <div class="flex gap-1 shrink-0">
              <button type="button" data-revok="${esc(r.id)}" data-val="${r.approved ? '0' : '1'}" class="v29-rev-toggle px-2 py-1 rounded-lg ${r.approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'} font-bold">${r.approved ? 'منشور ✓' : 'موافقة'}</button>
              <button type="button" data-revdel="${esc(r.id)}" class="v29-rev-del px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">✕</button>
            </div>
          </div>`).join('') : '<p class="text-slate-400">لا توجد تقييمات بعد.</p>'}</div>
        </div>
        <div class="border-t pt-3">
          <h4 class="font-black text-sm text-slate-900 mb-2">🎁 باقات التوفير (${bnds.length})</h4>
          <form id="v29BndForm" class="grid grid-cols-2 gap-1.5 mb-2">
            <input id="bndName" required placeholder="اسم الباقة (مثال: باقة حماية)" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
            <input id="bndItems" required placeholder="محتويات الباقة (كفر + سكرين + عدسات)" class="col-span-2 border rounded-xl px-2.5 py-1.5" />
            <input id="bndPrice" required placeholder="سعر الباقة $" class="border rounded-xl px-2.5 py-1.5" />
            <input id="bndOld" placeholder="السعر قبل الخصم $" class="border rounded-xl px-2.5 py-1.5" />
            <button type="submit" class="col-span-2 py-1.5 rounded-xl bg-blue-600 text-white font-black">+ إضافة باقة</button>
          </form>
          <div class="space-y-1">${bnds.map(b => `<div class="flex justify-between p-2 rounded-xl bg-blue-50/50"><span><b>${esc(b.name)}</b> ($${b.price})</span><button type="button" data-bnddel="${esc(b.id)}" class="v29-bnd-del text-rose-600 font-bold">حذف</button></div>`).join('')}</div>
        </div>
        <div class="border-t pt-3">
          <h4 class="font-black text-sm text-slate-900 mb-2">📸 معرض أعمال الصيانة (${gal.length})</h4>
          <form id="v29GalForm" class="space-y-1.5 mb-2">
            <input id="galTitle" required placeholder="عنوان العمل (مثال: تبديل شاشة iPhone 14 Pro)" class="w-full border rounded-xl px-2.5 py-1.5" />
            <input id="galCap" placeholder="وصف مختصر (اختياري)" class="w-full border rounded-xl px-2.5 py-1.5" />
            <input id="galFile" type="file" accept="image/*" required class="w-full text-[11px]" />
            <button type="submit" class="w-full py-1.5 rounded-xl bg-emerald-600 text-white font-black">+ رفع صورة للمعرض</button>
          </form>
          <div class="flex gap-2 overflow-x-auto">${gal.map(g => `<div class="w-24 shrink-0 text-center"><img src="${esc(g.image)}" class="w-24 h-16 object-cover rounded-lg border" /><button type="button" data-galdel="${esc(g.id)}" class="v29-gal-del text-[10px] text-rose-600 font-bold">حذف</button></div>`).join('')}</div>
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
      showToast('تمت إضافة الباقة ✓'); await loadAdminState(true); openContentModal();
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
      showToast('تم رفع الصورة للمعرض ✓'); await loadAdminState(true); openContentModal();
    };
  }

  function openV29SettingsModal() {
    if ((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.role === 'staff') return showToast('متاح للمدير فقط', 'error');
    const s = (typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE)?.settings || {};
    const st = s.stamps || { enabled: true, target: 5, rewardText: 'سكرين حماية مجاني أو خصم $3' };
    const loc = s.location || { enabled: false, lat: '', lng: '', radiusMeters: 500, mapsUrl: '', welcomeMsg: '' };
    const staff = s.staffPins || [];
    openModal(`
      <form id="v29CfgForm" class="space-y-3 max-h-[75vh] overflow-y-auto pr-1 text-xs">
        <h3 class="font-black text-base text-slate-900">⚙️ إعدادات الأختام والموقع وصلاحيات الكاشير</h3>
        <div class="bg-slate-50 p-3 rounded-2xl border space-y-2">
          <b class="text-emerald-800">⭐ كارت الأختام</b>
          <div class="grid grid-cols-3 gap-2">
            <input id="cfgStTarget" type="number" min="2" max="20" value="${st.target || 5}" class="bg-white border rounded-xl px-2.5 py-1.5 font-bold" />
            <input id="cfgStReward" type="text" value="${esc(st.rewardText || '')}" placeholder="الهدية" class="col-span-2 bg-white border rounded-xl px-2.5 py-1.5" />
          </div>
        </div>
        <div class="bg-blue-50/60 p-3 rounded-2xl border border-blue-100 space-y-2">
          <div class="flex items-center justify-between"><b class="text-blue-900">📍 إحداثيات المحل والترحيب عند القرب</b><button type="button" id="cfgGetGps" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold">تحديد موقعي الآن</button></div>
          <label class="inline-flex items-center gap-1.5 font-bold"><input id="cfgLocEn" type="checkbox" ${loc.enabled ? 'checked' : ''} /> تفعيل الترحيب الذكي عند القرب من المحل</label>
          <div class="grid grid-cols-3 gap-1.5">
            <input id="cfgLat" value="${esc(loc.lat || '')}" placeholder="Lat (خط العرض)" class="bg-white border rounded-xl px-2 py-1.5" />
            <input id="cfgLng" value="${esc(loc.lng || '')}" placeholder="Lng (خط الطول)" class="bg-white border rounded-xl px-2 py-1.5" />
            <input id="cfgRad" type="number" value="${loc.radiusMeters || 500}" placeholder="المسافة (متر)" class="bg-white border rounded-xl px-2 py-1.5" />
          </div>
          <input id="cfgMaps" value="${esc(loc.mapsUrl || '')}" placeholder="رابط Google Maps لمحلك" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
          <input id="cfgMsg" value="${esc(loc.welcomeMsg || '')}" placeholder="رسالة الترحيب عند القرب" class="w-full bg-white border rounded-xl px-2.5 py-1.5" />
        </div>
        <div class="bg-amber-50/60 p-3 rounded-2xl border border-amber-200 space-y-2">
          <b class="text-amber-900">🔑 حسابات الكاشير / الموظفين (سطر لكل موظف: الاسم:الرمز)</b>
          <textarea id="cfgStaff" rows="2" placeholder="أحمد:4455&#10;كريم:7788" class="w-full bg-white border rounded-xl px-2.5 py-1.5">${esc(staff.map(x => `${x.name}:${x.pin}`).join('\n'))}</textarea>
          <p class="text-[10px] text-amber-800">الكاشير يرى الزبائن والطلبات والصيانة وماسح QR فقط، ولا يرى الأرباح أو رأس المال أو الحذف.</p>
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white font-black">حفظ كل الإعدادات ✓</button>
      </form>
    `);
    document.getElementById('cfgGetGps').onclick = () => {
      if (!navigator.geolocation) return showToast('المتصفح لا يدعم GPS', 'error');
      navigator.geolocation.getCurrentPosition(p => {
        const lat = p.coords.latitude.toFixed(6), lng = p.coords.longitude.toFixed(6);
        document.getElementById('cfgLat').value = lat;
        document.getElementById('cfgLng').value = lng;
        if (!document.getElementById('cfgMaps').value) document.getElementById('cfgMaps').value = `https://maps.google.com/?q=${lat},${lng}`;
        showToast('تم التقاط إحداثيات محلك بنجاح 📍');
      }, () => showToast('يرجى السماح بإذن الموقع في المتصفح', 'error'));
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
      showToast('تم حفظ إعدادات v29 بنجاح ✓');
      closeModal();
      await loadAdminState(true);
    };
  }

  const iv = setInterval(() => {
    if ((typeof ADMIN_STATE==='undefined'?null:ADMIN_STATE) && document.querySelector('main')) {
      injectToolbar();
      applyStaffMode();
      clearInterval(iv);
    }
  }, 600);
})();

// v29c: Store Categories Manager (+ Add New Category button & inline dropdown option)
(function () {
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const getSt = () => (typeof ADMIN_STATE === 'undefined' ? null : ADMIN_STATE);

  function getCats() {
    const st = getSt();
    const list = st?.settings?.storeCategories;
    return (Array.isArray(list) && list.length) ? list.slice() : ['\u0645\u0648\u0628\u0627\u064a\u0644\u0627\u062a \u062c\u062f\u064a\u062f\u0629', '\u0645\u0633\u062a\u0639\u0645\u0644\u0629 \u0646\u0638\u064a\u0641\u0629', '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a', '\u0635\u064a\u0627\u0646\u0629 \u0648\u0634\u0627\u0634\u0627\u062a'];
  }

  async function saveNewCategory(name) {
    const clean = String(name || '').trim();
    if (!clean) return false;
    const cats = getCats();
    if (cats.includes(clean)) { showToast('\u0647\u0630\u0627 \u0627\u0644\u0642\u0633\u0645 \u0645\u0648\u062c\u0648\u062f \u0645\u0633\u0628\u0642\u0627\u064b', 'error'); return clean; }
    cats.push(clean);
    await adminApi('/api/admin/settings', 'PUT', { storeCategories: cats });
    const st = getSt();
    if (st && st.settings) st.settings.storeCategories = cats;
    showToast('\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0642\u0633\u0645: ' + clean + ' \u2713');
    return clean;
  }

  function openCatManagerModal() {
    const st = getSt();
    const cats = getCats();
    const prods = st?.products || [];
    openModal(`
      <h3 class="font-black text-base text-slate-900 mb-1">\ud83d\udcc1 \u0625\u062f\u0627\u0631\u0629 \u0648\u0625\u0636\u0627\u0641\u0629 \u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0628\u0636\u0627\u0639\u0629</h3>
      <p class="text-xs text-slate-500 mb-3">\u0623\u0636\u0641 \u0623\u064a \u0642\u0633\u0645 \u062c\u062f\u064a\u062f (\u0645\u062b\u0627\u0644: \u0633\u0645\u0627\u0639\u0627\u062a\u060c \u0643\u0641\u0631\u0627\u062a\u060c \u0634\u0648\u0627\u062d\u0646\u060c \u0633\u0627\u0639\u0627\u062a \u0630\u0643\u064a\u0629) \u0644\u064a\u0638\u0647\u0631 \u0641\u0648\u0631\u0627\u064b \u0639\u0646\u062f \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0646\u062a\u062c\u0627\u062a \u0648\u0641\u064a \u0627\u0644\u0645\u062a\u062c\u0631.</p>
      <form id="v29NewCatForm" class="flex gap-2 mb-3">
        <input id="v29NewCatIn" type="text" required placeholder="\u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u062c\u062f\u064a\u062f..." class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold" />
        <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">+ \u0625\u0636\u0627\u0641\u0629</button>
      </form>
      <div class="space-y-1.5 max-h-60 overflow-y-auto pr-1 text-xs">
        ${cats.map(cat => {
          const cnt = prods.filter(p => p.category === cat).length;
          return `<div class="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200">
            <span class="font-bold text-slate-800">${esc(cat)} <span class="text-[10px] text-slate-400">(${cnt} \u0645\u0646\u062a\u062c)</span></span>
            ${cats.length > 1 ? `<button type="button" data-delcat="${esc(cat)}" class="v29-del-cat px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">\u062d\u0630\u0641</button>` : ''}
          </div>`;
        }).join('')}
      </div>
    `);
    document.getElementById('v29NewCatForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const val = document.getElementById('v29NewCatIn').value.trim();
      if (!val) return;
      try {
        await saveNewCategory(val);
        await loadAdminState(true);
        openCatManagerModal();
      } catch (e) { showToast(e.message, 'error'); }
    };
    document.querySelectorAll('.v29-del-cat').forEach(btn => {
      btn.onclick = async () => {
        const target = btn.dataset.delcat;
        if (!confirm('\u062d\u0630\u0641 \u0627\u0644\u0642\u0633\u0645 "' + target + '" \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629\u061f')) return;
        const next = getCats().filter(x => x !== target);
        if (!next.length) return;
        await adminApi('/api/admin/settings', 'PUT', { storeCategories: next });
        showToast('\u062a\u0645 \u062d\u0630\u0641 \u0627\u0644\u0642\u0633\u0645 \u2713');
        await loadAdminState(true);
        openCatManagerModal();
      };
    });
  }

  function enhanceProductsUI() {
    if (!getSt()) return;
    // 1) Add "+ Ø¥Ø¶Ø§ÙØ© Ù‚Ø³Ù… Ø¬Ø¯ÙŠØ¯" button next to "+ Ø¥Ø¶Ø§ÙØ© Ù…Ù†ØªØ¬ Ø¬Ø¯ÙŠØ¯"
    if (!document.getElementById('v29AddCatBtn')) {
      const addProdBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('\u0625\u0636\u0627\u0641\u0629 \u0645\u0646\u062a\u062c \u062c\u062f\u064a\u062f'));
      if (addProdBtn && addProdBtn.parentElement) {
        const btn = document.createElement('button');
        btn.id = 'v29AddCatBtn';
        btn.type = 'button';
        btn.className = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition mr-2';
        btn.textContent = '+ \u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f';
        btn.onclick = openCatManagerModal;
        addProdBtn.parentElement.insertBefore(btn, addProdBtn);
      }
    }

    // 2) Add "âž• Ø¥Ø¶Ø§ÙØ© Ù‚Ø³Ù… Ø¬Ø¯ÙŠØ¯..." inside product category select dropdown
    const catSel = document.getElementById('pCat') || Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === '\u0645\u0648\u0628\u0627\u064a\u0644\u0627\u062a \u062c\u062f\u064a\u062f\u0629'));
    if (catSel && !catSel.dataset.v29CatWired) {
      catSel.dataset.v29CatWired = '1';
      if (!Array.from(catSel.options).some(o => o.value === '__ADD_NEW_CAT__')) {
        const opt = document.createElement('option');
        opt.value = '__ADD_NEW_CAT__';
        opt.textContent = '\u2795 \u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f...';
        catSel.insertBefore(opt, catSel.firstChild);
        if (catSel.options.length > 1) catSel.selectedIndex = 1;
      }
      catSel.addEventListener('change', async () => {
        if (catSel.value !== '__ADD_NEW_CAT__') return;
        const name = prompt('\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u062c\u062f\u064a\u062f (\u0645\u062b\u0627\u0644: \u0633\u0645\u0627\u0639\u0627\u062a\u060c \u0643\u0641\u0631\u0627\u062a\u060c \u0634\u0648\u0627\u062d\u0646):');
        if (!name || !name.trim()) { catSel.selectedIndex = 1; return; }
        try {
          const saved = await saveNewCategory(name.trim());
          if (saved) {
            if (!Array.from(catSel.options).some(o => o.value === saved)) {
              const newOpt = document.createElement('option');
              newOpt.value = saved;
              newOpt.textContent = saved;
              catSel.appendChild(newOpt);
            }
            catSel.value = saved;
          }
        } catch (e) { showToast(e.message, 'error'); catSel.selectedIndex = 1; }
      });
    }
  }

  setInterval(enhanceProductsUI, 600);
})();