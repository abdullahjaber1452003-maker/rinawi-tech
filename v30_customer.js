(function () {
  const API = 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function getSavedSession() {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      try {
        const v = JSON.parse(localStorage.getItem(k) || 'null');
        if (v && v.phone && (v.sessionToken || v.token)) return { phone: v.phone, token: v.sessionToken || v.token };
      } catch {}
    }
    const p = localStorage.getItem('rinawi_phone') || '';
    const t = localStorage.getItem('rinawi_token') || '';
    return (p && t) ? { phone: p, token: t } : null;
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000, toRad = d => d * Math.PI / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function checkProximity(locCfg, cust) {
    if (!locCfg || !locCfg.enabled || !locCfg.lat || !locCfg.lng) return;
    if (localStorage.getItem('rinawi_prox_optin') !== '1') return;
    const last = Number(localStorage.getItem('rinawi_prox_last') || 0);
    if (Date.now() - last < 12 * 3600 * 1000) return;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const dist = haversineMeters(pos.coords.latitude, pos.coords.longitude, Number(locCfg.lat), Number(locCfg.lng));
      if (dist <= (Number(locCfg.radiusMeters) || 500)) {
        localStorage.setItem('rinawi_prox_last', String(Date.now()));
        const balTxt = cust ? (' \u0631\u0635\u064a\u062f\u0643 \u0627\u0644\u062d\u0627\u0644\u064a $' + Number(cust.balance || 0).toFixed(2) + '.') : '';
        const msg = (locCfg.welcomeMsg || '\ud83d\udccd \u0623\u0646\u062a \u0642\u0631\u064a\u0628 \u0645\u0646 Rinawi Tech!') + balTxt;
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('Rinawi Tech \ud83d\udccd', { body: msg }); } catch {}
        }
        const bar = document.createElement('div');
        bar.className = 'fixed top-3 left-3 right-3 z-50 max-w-md mx-auto bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-2 text-xs';
        bar.innerHTML = `<div><b class="block text-sm">\ud83d\udccd \u0623\u0646\u062a \u0642\u0631\u064a\u0628 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644!</b><span>${esc(msg)}</span></div><div class="flex gap-1.5 shrink-0">${locCfg.mapsUrl ? `<a href="${esc(locCfg.mapsUrl)}" target="_blank" class="px-2.5 py-1.5 bg-white text-blue-700 font-black rounded-xl">\u0627\u0644\u062e\u0631\u064a\u0637\u0629</a>` : ''}<button onclick="this.closest('div.fixed').remove()" class="px-2 py-1.5 bg-white/20 rounded-xl font-bold">\u2715</button></div>`;
        document.body.appendChild(bar);
      }
    }, () => {}, { timeout: 8000, maximumAge: 60000 });
  }

  async function initV30() {
    try {
      const pubRes = await fetch(API + '/api/public').then(r => r.json());
      const settings = pubRes.settings || {};
      const products = pubRes.products || [];
      const sess = getSavedSession();
      let cust = null;
      if (sess) {
        const me = await fetch(API + '/api/customer/me?phone=' + encodeURIComponent(sess.phone), { headers: { 'X-Session-Token': sess.token } }).then(r => r.json()).catch(() => null);
        if (me && me.customer) cust = me.customer;
      }

      checkProximity(settings.location, cust);

      const host = document.createElement('section');
      host.id = 'v30CustomerSections';
      host.className = 'max-w-5xl mx-auto px-3 sm:px-4 pt-4 pb-24 space-y-5';
      const waShop = (settings.whatsappNumber || '96171906604').replace(/[^\d]/g, '');
      const stCfg = settings.stamps || { enabled: true, target: 5, rewardText: '\u0633\u0643\u0631\u064a\u0646 \u062d\u0645\u0627\u064a\u0629 \u0645\u062c\u0627\u0646\u064a \u0623\u0648 \u062e\u0635\u0645 $3' };
      const curStamps = cust ? (Number(cust.stamps) || 0) : 0;
      const target = Math.max(2, Number(stCfg.target) || 5);
      const qrData = cust ? encodeURIComponent('RINAWI:' + cust.phone) : '';
      let html = '';
      // Subcategories are now integrated directly into the main store filter bar in index.html

      if (cust) {
        const dots = Array.from({ length: target }, (_, i) => i < curStamps
          ? `<div class="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black shadow-sm">\u2713</div>`
          : `<div class="w-9 h-9 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 text-slate-400 flex items-center justify-center text-xs font-bold">${i + 1}</div>`
        ).join('');
        html += `
          <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div class="md:col-span-8 space-y-2.5">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <h3 class="font-black text-slate-900 text-sm sm:text-base">\u2b50 \u0643\u0627\u0631\u062a \u0627\u0644\u0623\u062e\u062a\u0627\u0645 \u0627\u0644\u062e\u0627\u0635 \u0628\u0643 (${curStamps} / ${target})</h3>
                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">\u0627\u0644\u0647\u062f\u064a\u0629: ${esc(stCfg.rewardText)}</span>
              </div>
              <div class="flex flex-wrap gap-2">${dots}</div>
              <p class="text-xs text-slate-500">${curStamps >= target ? '\ud83c\udf89 \u0645\u0628\u0631\u0648\u0643! \u0647\u062f\u064a\u062a\u0643 \u062c\u0627\u0647\u0632\u0629\u060c \u0623\u0638\u0647\u0631 \u0627\u0644\u0643\u0648\u062f \u0644\u0644\u0643\u0627\u0634\u064a\u0631 \u0641\u064a \u0627\u0644\u0645\u062d\u0644.' : `\u0641\u0627\u0636\u0644 <b>${target - curStamps}</b> \u0623\u062e\u062a\u0627\u0645 \u0641\u0642\u0637 \u0644\u0644\u062d\u0635\u0648\u0644 \u0639\u0644\u0649 \u0647\u062f\u064a\u062a\u0643!`}</p>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" id="v30BdayBtn" class="px-3 py-1.5 rounded-xl bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 text-xs font-bold">\ud83c\udf82 ${cust.birthday ? '\u0639\u064a\u062f \u0645\u064a\u0644\u0627\u062f\u0643: ' + esc(cust.birthday) : '\u0623\u0636\u0641 \u0639\u064a\u062f \u0645\u064a\u0644\u0627\u062f\u0643 \u0644\u0647\u062f\u064a\u0629 \u062e\u0627\u0635\u0629'}</button>
                ${settings.location?.enabled ? `<button type="button" id="v30ProxBtn" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold">\ud83d\udccd ${localStorage.getItem('rinawi_prox_optin') === '1' ? '\u062a\u0631\u062d\u064a\u0628 \u0627\u0644\u0642\u0631\u0628 \u0645\u0641\u0639\u0651\u0644 \u2713' : '\u062a\u0641\u0639\u064a\u0644 \u062a\u0631\u062d\u064a\u0628 \u0627\u0644\u0642\u0631\u0628 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644'}</button>` : ''}
              </div>
            </div>
            <div class="md:col-span-4 flex flex-col items-center justify-center bg-slate-50 rounded-2xl p-3 border border-slate-200">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${qrData}" alt="QR" class="w-28 h-28 rounded-xl bg-white p-1.5 border border-slate-200" />
              <span class="text-[11px] font-bold text-slate-600 mt-1.5">\u0623\u0638\u0647\u0631 \u0647\u0630\u0627 \u0627\u0644\u0640 QR \u0644\u0644\u0643\u0627\u0634\u064a\u0631 \u0639\u0644\u0649 \u0627\u0644\u0643\u0627\u0648\u0646\u062a\u0631</span>
            </div>
          </div>`;
      } else if (settings.location?.enabled) {
        html += `<div class="flex justify-center"><button type="button" id="v30ProxBtn" class="px-4 py-2 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-black">\ud83d\udccd ${localStorage.getItem('rinawi_prox_optin') === '1' ? '\u062a\u0631\u062d\u064a\u0628 \u0627\u0644\u0642\u0631\u0628 \u0645\u0641\u0639\u0651\u0644 \u2713' : '\u0641\u0639\u0651\u0644 \u0639\u0631\u0648\u0636 \u0648\u062a\u0631\u062d\u064a\u0628 \u0627\u0644\u0642\u0631\u0628 \u0645\u0646 Rinawi Tech'}</button></div>`;
      }

      const bundles = pubRes.bundles || [];
      if (bundles.length) {
        html += `<div class="space-y-2.5"><h3 class="font-black text-slate-900 text-base">\ud83c\udf81 \u0628\u0627\u0642\u0627\u062a \u0627\u0644\u062a\u0648\u0641\u064a\u0631 \u0627\u0644\u062c\u0627\u0647\u0632\u0629</h3><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${bundles.map(b => {
          const msg = encodeURIComponent('\u0645\u0631\u062d\u0628\u0627\u064b Rinawi Tech\u060c \u0623\u0631\u064a\u062f \u0637\u0644\u0628 \u0628\u0627\u0642\u0629: ' + b.name + ' ($' + b.price + ')');
          return `<div class="bg-gradient-to-br from-indigo-50 via-white to-blue-50 rounded-3xl p-4 border border-indigo-100 shadow-sm flex flex-col justify-between gap-3"><div><span class="font-black text-slate-900 text-sm">${esc(b.name)}</span><p class="text-xs text-slate-600 mt-1">${esc(b.itemsText)}</p></div><div class="flex items-center justify-between pt-2 border-t border-indigo-100/70"><div><span class="text-lg font-black text-blue-700">$${b.price}</span>${b.oldPrice > b.price ? ` <span class="text-xs line-through text-slate-400">$${b.oldPrice}</span>` : ''}</div><a href="https://wa.me/${waShop}?text=${msg}" target="_blank" class="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-black">\u0627\u0637\u0644\u0628 \u0627\u0644\u0628\u0627\u0642\u0629</a></div></div>`;
        }).join('')}</div></div>`;
      }

      const gallery = pubRes.gallery || [];
      if (gallery.length) {
        html += `<div class="space-y-2.5"><h3 class="font-black text-slate-900 text-base">\ud83d\udcf8 \u0645\u0646 \u0623\u0639\u0645\u0627\u0644\u0646\u0627 \u0641\u064a \u0627\u0644\u0635\u064a\u0627\u0646\u0629 \u0648\u0627\u0644\u0623\u062c\u0647\u0632\u0629</h3><div class="flex gap-3 overflow-x-auto pb-2">${gallery.map(g => `<div class="w-56 shrink-0 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"><img src="${esc(g.image)}" class="w-full h-36 object-cover bg-slate-100" /><div class="p-2.5 font-black text-xs text-slate-900 truncate">${esc(g.title)}</div></div>`).join('')}</div></div>`;
      }

      const reviews = pubRes.reviews || [];
      html += `
        <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-black text-slate-900 text-base">\u2b50 \u0622\u0631\u0627\u0621 \u0648\u062a\u0642\u064a\u064a\u0645\u0627\u062a \u0632\u0628\u0627\u0626\u0646\u0646\u0627</h3>
            <button type="button" id="v30OpenRevBtn" class="px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black">\u270d\ufe0f \u0642\u064a\u0651\u0645 \u062a\u062c\u0631\u0628\u062a\u0643 \u0645\u0639\u0646\u0627</button>
          </div>
          ${reviews.length ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">${reviews.slice(0, 6).map(r => `<div class="bg-slate-50 rounded-2xl p-3 border border-slate-100"><div class="flex items-center justify-between text-xs mb-1"><b>${esc(r.customerName)}</b><span class="text-amber-500">${'\u2605'.repeat(r.rating)}${'\u2606'.repeat(5 - r.rating)}</span></div><p class="text-xs text-slate-600">${esc(r.comment)}</p></div>`).join('')}</div>` : '<p class="text-xs text-slate-400">\u0643\u0646 \u0623\u0648\u0644 \u0645\u0646 \u064a\u0634\u0627\u0631\u0643 \u062a\u062c\u0631\u0628\u062a\u0647 \u0645\u0639 Rinawi Tech!</p>'}
        </div>`;

      html += `
        <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button type="button" id="v33HelpBtn" class="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 shadow-sm text-xs font-black text-slate-800">❓ المساعدة والأسئلة الشائعة</button>
          ${settings.location?.mapsUrl ? `<a href="${esc(settings.location.mapsUrl)}" target="_blank" class="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white shadow-sm text-xs font-black">📍 موقع المحل على الخريطة</a>` : ''}
        </div>`;

      host.innerHTML = html;
      document.body.appendChild(host);

      document.getElementById('v33HelpBtn')?.addEventListener('click', () => {
        document.getElementById('v33HelpModal')?.remove();
        const m = document.createElement('div');
        m.id = 'v33HelpModal';
        m.className = 'fixed inset-0 z-[9990] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3';
        m.innerHTML = `<div class="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl relative space-y-3 max-h-[85vh] overflow-y-auto" dir="rtl"><button type="button" id="v33HelpC" class="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 font-black">✕</button><h3 class="font-black text-base text-slate-900">❓ المساعدة وكيف تستفيد من التطبيق</h3><div class="grid grid-cols-2 gap-2 text-xs"><div class="bg-slate-50 p-2.5 rounded-xl"><b class="text-blue-700 block">1. تصفّح واطلب</b>تصفّح الموبايلات والتشريجات واطلب بضغطة زر.</div><div class="bg-slate-50 p-2.5 rounded-xl"><b class="text-emerald-700 block">2. كاش باك وأختام</b>فعّل بطاقتك واجمع رصيداً وأختاماً بكل زيارة.</div><div class="bg-slate-50 p-2.5 rounded-xl"><b class="text-violet-700 block">3. تابع صيانتك</b>اعرف حالة جهازك وكفالتك الرقمية لحظة بلحظة.</div><div class="bg-slate-50 p-2.5 rounded-xl"><b class="text-amber-700 block">4. اصرف رصيدك</b>استخدم رصيدك كخصم مباشر على الإكسسوارات.</div></div><div class="space-y-1.5 text-xs"><details class="bg-slate-50 rounded-xl p-2.5"><summary class="font-bold cursor-pointer">كيف أجمع وأصرف الكاش باك؟</summary><p class="text-slate-600 mt-1">كل فاتورة مسجلة برقمك تضيف كاش باك لبطاقتك تلقائياً، وعند الوصول للحد الأدنى يمكنك خصم الرصيد مباشرة في المحل أو من السلة.</p></details><details class="bg-slate-50 rounded-xl p-2.5"><summary class="font-bold cursor-pointer">كيف أدفع عبر Whish Money؟</summary><p class="text-slate-600 mt-1">حوّل على رقم Whish الخاص بالمحل (${esc(settings.whishNumber || '76426252')}) وأرسل لقطة التحويل عبر واتساب للتأكيد الفوري.</p></details><details class="bg-slate-50 rounded-xl p-2.5"><summary class="font-bold cursor-pointer">كيف يعمل كارت الأختام؟</summary><p class="text-slate-600 mt-1">أظهر الـ QR الخاص ببطاقتك للكاشير في كل زيارة لتحصل على ختم، وعند إكمال ${target} أختام تحصل على: ${esc(stCfg.rewardText)}.</p></details></div>${settings.location?.mapsUrl ? `<a href="${esc(settings.location.mapsUrl)}" target="_blank" class="w-full inline-flex items-center justify-center py-2.5 rounded-xl bg-slate-900 text-white text-xs font-black">📍 فتح موقع Rinawi Tech على خرائط Google</a>` : ''}</div>`;
        m.onclick = e => { if (e.target === m) m.remove(); };
        document.body.appendChild(m);
        document.getElementById('v33HelpC').onclick = () => m.remove();
      });

      document.getElementById('v30ProxBtn')?.addEventListener('click', async () => {
        if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
        localStorage.setItem('rinawi_prox_optin', '1');
        localStorage.removeItem('rinawi_prox_last');
        checkProximity(settings.location, cust);
        alert('\u062a\u0645 \u062a\u0641\u0639\u064a\u0644 \u062a\u0631\u062d\u064a\u0628 \u0627\u0644\u0642\u0631\u0628 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644 \u2713');
      });

      document.getElementById('v30BdayBtn')?.addEventListener('click', async () => {
        const val = prompt('\u0623\u062f\u062e\u0644 \u062a\u0627\u0631\u064a\u062e \u0645\u064a\u0644\u0627\u062f\u0643 (2000-05-14):', cust?.birthday || '');
        if (!val || !sess) return;
        await fetch(API + '/api/customer/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Session-Token': sess.token }, body: JSON.stringify({ phone: sess.phone, birthday: val.trim() }) });
        alert('\u062a\u0645 \u062d\u0641\u0638 \u062a\u0627\u0631\u064a\u062e \u0645\u064a\u0644\u0627\u062f\u0643 \ud83c\udf82');
        location.reload();
      });

      document.querySelectorAll('.v31-sub-pill').forEach(btn => {
        btn.onclick = () => {
          const cat = btn.dataset.fcat, sb = btn.dataset.fsub;
          const box = document.getElementById('v31SubResults');
          if (!box) return;
          const list = products.filter(p => p.category === cat && p.subCategory === sb);
          box.classList.remove('hidden');
          box.innerHTML = list.length ? list.map(p => `<div class="bg-slate-50 rounded-2xl p-2.5 border border-slate-200 flex flex-col justify-between gap-2 text-xs"><div><img src="${esc(p.image || 'assets/phones.jpg')}" class="w-full h-24 object-cover rounded-xl mb-1.5 bg-white" /><b class="text-slate-900 block truncate">${esc(p.name)}</b><span class="text-[10px] text-slate-500">${esc(sb)}</span></div><div class="flex items-center justify-between"><b class="text-blue-700">$${p.price}</b><a href="https://wa.me/${waShop}?text=${encodeURIComponent('مرحباً، أريد طلب: ' + p.name + ' (' + sb + ')')}" target="_blank" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-black">اطلب</a></div></div>`).join('') : '<p class="col-span-full text-xs text-slate-400 text-center py-2">لا توجد منتجات في هذا القسم الفرعي بعد.</p>';
        };
      });

      document.getElementById('v30OpenRevBtn')?.addEventListener('click', () => {
        document.getElementById('v31RevModal')?.remove();
        let stars = 5;
        const w = document.createElement('div');
        w.id = 'v31RevModal';
        w.className = 'fixed inset-0 z-[9990] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3';
        w.innerHTML = `<div class="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl relative space-y-3" dir="rtl"><button type="button" id="v31RC" class="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 font-black">✕</button><h3 class="font-black text-base text-slate-900">⭐ قيّم تجربتك معنا</h3><p class="text-xs text-slate-500">اختر النجوم (التعليق اختياري)</p><div class="flex justify-center gap-2 py-1 text-3xl">${[1,2,3,4,5].map(n => `<button type="button" data-st="${n}" class="v31-st text-amber-400">★</button>`).join('')}</div><form id="v31RF" class="space-y-2"><input id="v31RN" required value="${esc(cust?.name || '')}" placeholder="اسمك الكريم" class="w-full bg-slate-50 border rounded-xl px-3 py-2 text-xs font-bold" /><textarea id="v31RT" rows="2" placeholder="تعليقك (اختياري)..." class="w-full bg-slate-50 border rounded-xl px-3 py-2 text-xs"></textarea><button type="submit" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs">إرسال التقييم ⭐</button></form></div>`;
        w.onclick = e => { if (e.target === w) w.remove(); };
        document.body.appendChild(w);
        document.getElementById('v31RC').onclick = () => w.remove();
        document.querySelectorAll('.v31-st').forEach(b => b.onclick = () => {
          stars = Number(b.dataset.st);
          document.querySelectorAll('.v31-st').forEach(x => x.className = 'v31-st ' + (Number(x.dataset.st) <= stars ? 'text-amber-400' : 'text-slate-300'));
        });
        document.getElementById('v31RF').onsubmit = async ev => {
          ev.preventDefault();
          const name = document.getElementById('v31RN').value.trim();
          const comment = document.getElementById('v31RT').value.trim();
          if (!name) return;
          const r = await fetch(API + '/api/customer/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerName: name, phone: cust?.phone || '', rating: stars, comment }) }).then(x => x.json());
          w.remove();
          alert(r.ok ? 'شكراً لتقييمك! تم الحفظ بنجاح ⭐' : (r.error || 'حدث خطأ'));
        };
      });
    } catch {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(initV30, 700));
  else setTimeout(initV30, 700);
})();

;(function(){
  if (window.__v51Cust1323) return;
  window.__v51Cust1323 = true;
  var params = new URLSearchParams(window.location.search || '');
  var code = (params.get('u1323') || '').trim();
  if (!code) return;
  function show() {
    if (document.getElementById('v51U1323Modal')) return;
    try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){}
    var bg = document.createElement('div');
    bg.id = 'v51U1323Modal';
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.78);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px;direction:rtl;font-family:inherit;';
    bg.innerHTML = ''
      + '<div style="background:#fff;border-radius:20px;padding:22px;max-width:400px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.35);">'
      + '  <div style="font-size:32px;margin-bottom:6px;">\ud83d\udce1</div>'
      + '  <div style="font-size:19px;font-weight:900;color:#0f172a;margin-bottom:6px;">\u062a\u0641\u0639\u064a\u0644 \u062e\u062f\u0645\u0629 \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (1323)</div>'
      + '  <div style="font-size:13px;color:#475569;margin-bottom:12px;">\u062a\u0645 \u0646\u0633\u062e \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u2014 \u0627\u0636\u063a\u0637 \u0627\u0644\u0632\u0631 \u0623\u062f\u0646\u0627\u0647 \u0644\u0641\u062a\u062d \u0631\u0633\u0627\u0644\u0629 1323 \u0648\u0625\u0631\u0633\u0627\u0644\u0647:</div>'
      + '  <div id="v51CodeBox" style="background:#eff6ff;border:2px dashed #3b82f6;border-radius:12px;padding:12px;font-size:20px;font-weight:900;color:#1d4ed8;letter-spacing:1px;margin-bottom:14px;word-break:break-all;"></div>'
      + '  <a id="v51SmsGo" href="sms:1323?&body=' + encodeURIComponent(code) + '" style="display:block;background:#16a34a;color:#fff;text-decoration:none;border-radius:12px;padding:13px;font-weight:900;font-size:16px;margin-bottom:10px;">\ud83d\udcf1 \u0627\u0641\u062a\u062d 1323 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0642\u0645</a>'
      + '  <button type="button" id="v51CopyGo" style="width:100%;background:#2563eb;color:#fff;border:none;border-radius:12px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;margin-bottom:8px;">\ud83d\udccb \u0646\u0633\u062e \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644</button>'
      + '  <button type="button" id="v51CloseGo" style="width:100%;background:#f1f5f9;color:#475569;border:none;border-radius:12px;padding:9px;font-weight:700;font-size:13px;cursor:pointer;">\u0625\u063a\u0644\u0627\u0642 \u0648\u0627\u0644\u062f\u062e\u0648\u0644 \u0644\u0644\u0645\u062a\u062c\u0631</button>'
      + '</div>';
    document.body.appendChild(bg);
    document.getElementById('v51CodeBox').textContent = code;
    document.getElementById('v51CopyGo').onclick = function(){
      try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){}
      this.textContent = '\u2705 \u062a\u0645 \u0627\u0644\u0646\u0633\u062e!';
    };
    document.getElementById('v51SmsGo').onclick = function(){
      try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){}
    };
    document.getElementById('v51CloseGo').onclick = function(){ bg.remove(); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
})();

;(function(){
  if (window.__v53CustOrders1323) return;
  window.__v53CustOrders1323 = true;

  var LAST_CUST = null;
  var LAST_ORDERS = [];
  var origF = window.fetch;
  window.fetch = function(input, init) {
    var p = origF.apply(this, arguments);
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/customer') !== -1) {
        p.then(function(res){
          return res.clone().json().then(function(d){
            var c = (d && d.customer) || (d && d.phone ? d : null);
            if (c) {
              LAST_CUST = c;
              LAST_ORDERS = (d && Array.isArray(d.orders)) ? d.orders : (c.orders || []);
              setTimeout(injectIntoOrders, 120);
            }
          }).catch(function(){});
        }).catch(function(){});
      }
    } catch(e){}
    return p;
  };

  function injectIntoOrders() {
    if (!LAST_CUST) return;
    var pending = LAST_CUST.pendingUshare;
    var orders = LAST_ORDERS || LAST_CUST.orders || [];
    if (!pending && !orders.some(function(o){ return o.ushareCode; })) return;

    var badges = document.querySelectorAll('span, div, strong, b');
    for (var i = 0; i < badges.length; i++) {
      var el = badges[i];
      if (el.children && el.children.length > 0) continue;
      var bt = (el.textContent || '').trim();
      if (bt.length > 24 || !/ORD-\d+/.test(bt)) continue;
      var oid = bt.match(/ORD-\d+/)[0];

      var code = '';
      var matchedOrd = orders.find(function(o){
        return String(o.id || '') === oid || ('ORD-' + String(o.id || '')) === oid || String(o.orderNumber || '') === oid;
      });
      if (matchedOrd && matchedOrd.ushareCode) code = matchedOrd.ushareCode;
      else if (pending && (!pending.orderId || pending.orderId === oid)) code = pending.code;
      if (!code) continue;

      var card = el;
      for (var d = 0; d < 6 && card && card.parentElement; d++) {
        card = card.parentElement;
        if ((card.textContent || '').match(/ORD-\d+/g).length > 1) { card = null; break; }
        if (card.clientHeight > 60 && card.tagName === 'DIV') break;
      }
      if (!card || card.querySelector('[data-v53-act]')) continue;

      var btn = document.createElement('a');
      btn.setAttribute('data-v53-act', '1');
      btn.href = 'sms:1323?&body=' + encodeURIComponent(code);
      btn.style.cssText = 'display:block;margin-top:8px;text-align:center;background:#16a34a;color:#fff;text-decoration:none;border-radius:10px;padding:9px 12px;font-weight:900;font-size:13px;';
      btn.textContent = '\ud83d\udcf1 \u0627\u0636\u063a\u0637 \u0644\u062a\u0641\u0639\u064a\u0644 \u0627\u0644\u062e\u062f\u0645\u0629 (1323) \u2014 \u0627\u0644\u0631\u0642\u0645: ' + code;
      btn.onclick = function(){ try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){} };
      card.appendChild(btn);
    }
  }

  var t = null;
  var mo = new MutationObserver(function(){
    if (t) clearTimeout(t);
    t = setTimeout(injectIntoOrders, 120);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();

;(function(){
  if (window.__v52CustPendingUshare) return;
  window.__v52CustPendingUshare = true;
  var origF = window.fetch;
  function getBase() {
    if (window.RINAWI_CONFIG && window.RINAWI_CONFIG.API_BASE) return window.RINAWI_CONFIG.API_BASE.replace(/\/+$/, '');
    return 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  }
  function showPendingBanner(cust) {
    if (!cust || !cust.pendingUshare || !cust.pendingUshare.code) {
      var old = document.getElementById('v52CustUshareBar');
      if (old) old.remove();
      return;
    }
    var u = cust.pendingUshare;
    var code = String(u.code).trim();
    try {
      var seenKey = 'v52_notified_' + (u.updatedAt || code);
      if (!localStorage.getItem(seenKey)) {
        localStorage.setItem(seenKey, '1');
        if (window.Notification && Notification.permission === 'granted') {
          new Notification('\ud83d\udce1 \u0643\u0648\u062f \u062a\u0641\u0639\u064a\u0644 \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (1323) \u062c\u0627\u0647\u0632!', {
            body: '\u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644: ' + code + ' \u2014 \u0627\u0636\u063a\u0637 \u0644\u0644\u062a\u0641\u0639\u064a\u0644 \u0627\u0644\u0622\u0646'
          });
        }
      }
    } catch(e){}
    if (document.getElementById('v52CustUshareBar')) return;
    var bar = document.createElement('div');
    bar.id = 'v52CustUshareBar';
    bar.style.cssText = 'position:fixed;bottom:14px;right:14px;left:14px;max-width:460px;margin:0 auto;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;border-radius:18px;padding:14px 16px;box-shadow:0 14px 36px rgba(30,58,138,.45);z-index:99990;direction:rtl;font-family:inherit;';
    bar.innerHTML = ''
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">'
      + '  <strong style="font-size:15px;">\ud83d\udce1 \u0643\u0648\u062f \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (1323) \u062c\u0627\u0647\u0632!</strong>'
      + '  <button type="button" id="v52BarHide" style="border:none;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:3px 9px;cursor:pointer;font-size:12px;">\u2713 \u062a\u0645 \u0627\u0644\u062a\u0641\u0639\u064a\u0644</button>'
      + '</div>'
      + '<div style="font-size:13px;opacity:.95;margin-bottom:10px;">\u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644: <strong id="v52BarCode" style="background:rgba(255,255,255,.18);padding:2px 8px;border-radius:6px;"></strong></div>'
      + '<div style="display:flex;gap:8px;">'
      + '  <a id="v52BarSms" href="sms:1323?&body=' + encodeURIComponent(code) + '" style="flex:1;text-align:center;background:#16a34a;color:#fff;text-decoration:none;border-radius:10px;padding:10px;font-weight:900;font-size:14px;">\ud83d\udcf1 \u0627\u0641\u062a\u062d 1323 \u0648\u0623\u0631\u0633\u0644</a>'
      + '  <button type="button" id="v52BarCopy" style="background:#fff;color:#1e3a8a;border:none;border-radius:10px;padding:10px 14px;font-weight:800;font-size:13px;cursor:pointer;">\ud83d\udccb \u0646\u0633\u062e</button>'
      + '</div>';
    document.body.appendChild(bar);
    document.getElementById('v52BarCode').textContent = code;
    document.getElementById('v52BarCopy').onclick = function(){ try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){} this.textContent = '\u2705 \u0646\u064f\u0633\u062e'; };
    document.getElementById('v52BarSms').onclick = function(){ try { navigator.clipboard && navigator.clipboard.writeText(code); } catch(e){} };
    document.getElementById('v52BarHide').onclick = function(){
      bar.remove();
      origF(getBase() + '/api/customer/ushare-done', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: cust.phone }) }).catch(function(){});
    };
  }
  window.fetch = function(input, init) {
    var p = origF.apply(this, arguments);
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/customer') !== -1) {
        p.then(function(res){
          return res.clone().json().then(function(d){
            var c = (d && d.customer) || (d && d.phone ? d : null);
            if (c) setTimeout(function(){ showPendingBanner(c); }, 80);
          }).catch(function(){});
        }).catch(function(){});
      }
    } catch(e){}
    return p;
  };
})();