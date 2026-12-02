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
        const balTxt = cust ? ` رصيدك الحالي $${Number(cust.balance || 0).toFixed(2)}.` : '';
        const msg = (locCfg.welcomeMsg || '📍 أنت قريب من Rinawi Tech!') + balTxt;
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('Rinawi Tech 📍', { body: msg }); } catch {}
        }
        const bar = document.createElement('div');
        bar.className = 'fixed top-3 left-3 right-3 z-50 max-w-md mx-auto bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-2 text-xs';
        bar.innerHTML = `<div><b class="block text-sm">📍 أنت قريب من المحل!</b><span>${esc(msg)}</span></div><div class="flex gap-1.5 shrink-0">${locCfg.mapsUrl ? `<a href="${esc(locCfg.mapsUrl)}" target="_blank" class="px-2.5 py-1.5 bg-white text-blue-700 font-black rounded-xl">الخريطة</a>` : ''}<button onclick="this.closest('div.fixed').remove()" class="px-2 py-1.5 bg-white/20 rounded-xl font-bold">✕</button></div>`;
        document.body.appendChild(bar);
      }
    }, () => {}, { timeout: 8000, maximumAge: 60000 });
  }

  async function initV29() {
    try {
      const pubRes = await fetch(API + '/api/public').then(r => r.json());
      const settings = pubRes.settings || {};
      const sess = getSavedSession();
      let cust = null;
      if (sess) {
        const me = await fetch(API + '/api/customer/me?phone=' + encodeURIComponent(sess.phone), { headers: { 'X-Session-Token': sess.token } }).then(r => r.json()).catch(() => null);
        if (me && me.customer) cust = me.customer;
      }

      checkProximity(settings.location, cust);

      const host = document.createElement('section');
      host.id = 'v29CustomerSections';
      host.className = 'max-w-5xl mx-auto px-3 sm:px-4 pt-4 pb-24 space-y-5';
      const waShop = (settings.whatsappNumber || '96171906604').replace(/[^\d]/g, '');
      const stCfg = settings.stamps || { enabled: true, target: 5, rewardText: 'سكرين حماية مجاني أو خصم $3' };
      const curStamps = cust ? (Number(cust.stamps) || 0) : 0;
      const target = Math.max(2, Number(stCfg.target) || 5);
      const qrData = cust ? encodeURIComponent('RINAWI:' + cust.phone) : '';

      let html = '';

      if (cust) {
        const dots = Array.from({ length: target }, (_, i) => i < curStamps
          ? `<div class="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black shadow-sm">✓</div>`
          : `<div class="w-9 h-9 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 text-slate-400 flex items-center justify-center text-xs font-bold">${i + 1}</div>`
        ).join('');
        html += `
          <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div class="md:col-span-8 space-y-2.5">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <h3 class="font-black text-slate-900 text-sm sm:text-base">⭐ كارت الأختام الخاص بك (${curStamps} / ${target})</h3>
                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">الهدية: ${esc(stCfg.rewardText)}</span>
              </div>
              <div class="flex flex-wrap gap-2">${dots}</div>
              <p class="text-xs text-slate-500">${curStamps >= target ? '🎉 مبروك! هديتك جاهزة، أظهر الكود للكاشير في المحل.' : `فاضل <b>${target - curStamps}</b> أختام فقط للحصول على هديتك!`}</p>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" id="v29BdayBtn" class="px-3 py-1.5 rounded-xl bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 text-xs font-bold">🎂 ${cust.birthday ? 'عيد ميلادك: ' + esc(cust.birthday) : 'أضف عيد ميلادك لهدية خاصة'}</button>
                ${settings.location?.enabled ? `<button type="button" id="v29ProxBtn" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold">📍 ${localStorage.getItem('rinawi_prox_optin') === '1' ? 'ترحيب القرب مفعّل ✓' : 'تفعيل ترحيب القرب من المحل'}</button>` : ''}
              </div>
            </div>
            <div class="md:col-span-4 flex flex-col items-center justify-center bg-slate-50 rounded-2xl p-3 border border-slate-200">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${qrData}" alt="QR" class="w-28 h-28 rounded-xl bg-white p-1.5 border border-slate-200" />
              <span class="text-[11px] font-bold text-slate-600 mt-1.5">أظهر هذا الـ QR للكاشير على الكاونتر</span>
            </div>
          </div>`;
      } else if (settings.location?.enabled) {
        html += `<div class="flex justify-center"><button type="button" id="v29ProxBtn" class="px-4 py-2 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-black">📍 ${localStorage.getItem('rinawi_prox_optin') === '1' ? 'ترحيب القرب من المحل مفعّل ✓' : 'فعّل عروض وترحيب القرب من محل Rinawi Tech'}</button></div>`;
      }

      const bundles = pubRes.bundles || [];
      if (bundles.length) {
        html += `
          <div class="space-y-2.5">
            <h3 class="font-black text-slate-900 text-base">🎁 باقات التوفير الجاهزة</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              ${bundles.map(b => {
                const msg = encodeURIComponent(`مرحباً Rinawi Tech، أريد طلب باقة التوفير: ${b.name} ($${b.price})`);
                return `<div class="bg-gradient-to-br from-indigo-50 via-white to-blue-50 rounded-3xl p-4 border border-indigo-100 shadow-sm flex flex-col justify-between gap-3">
                  <div>
                    <div class="flex items-center justify-between gap-2"><span class="font-black text-slate-900 text-sm">${esc(b.name)}</span>${b.cashback > 0 ? `<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">+$${b.cashback} كاش باك</span>` : ''}</div>
                    <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${esc(b.itemsText)}</p>
                  </div>
                  <div class="flex items-center justify-between pt-2 border-t border-indigo-100/70">
                    <div><span class="text-lg font-black text-blue-700">$${b.price}</span>${b.oldPrice > b.price ? ` <span class="text-xs line-through text-slate-400">$${b.oldPrice}</span>` : ''}</div>
                    <a href="https://wa.me/${waShop}?text=${msg}" target="_blank" class="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black">اطلب الباقة</a>
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>`;
      }

      const gallery = pubRes.gallery || [];
      if (gallery.length) {
        html += `
          <div class="space-y-2.5">
            <h3 class="font-black text-slate-900 text-base">📸 من أعمالنا في الصيانة والأجهزة</h3>
            <div class="flex gap-3 overflow-x-auto pb-2">
              ${gallery.map(g => `<div class="w-56 shrink-0 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <img src="${esc(g.image)}" alt="${esc(g.title)}" class="w-full h-36 object-cover bg-slate-100" />
                <div class="p-2.5"><div class="font-black text-xs text-slate-900 truncate">${esc(g.title)}</div>${g.caption ? `<p class="text-[11px] text-slate-500 mt-0.5 line-clamp-2">${esc(g.caption)}</p>` : ''}</div>
              </div>`).join('')}
            </div>
          </div>`;
      }

      const reviews = pubRes.reviews || [];
      html += `
        <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-black text-slate-900 text-base">⭐ آراء وتقييمات زبائننا</h3>
            <button type="button" id="v29OpenRevBtn" class="px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black">✍️ قيّم تجربتك معنا</button>
          </div>
          ${reviews.length ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">${reviews.slice(0, 6).map(r => `
            <div class="bg-slate-50 rounded-2xl p-3 border border-slate-100">
              <div class="flex items-center justify-between text-xs mb-1"><b class="text-slate-900">${esc(r.customerName)}</b><span class="text-amber-500">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span></div>
              <p class="text-xs text-slate-600 leading-relaxed">${esc(r.comment)}</p>
            </div>`).join('')}</div>` : '<p class="text-xs text-slate-400">كن أول من يشارك تجربته مع Rinawi Tech!</p>'}
        </div>`;

      html += `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm">
            <h3 class="font-black text-slate-900 text-sm mb-3">🚀 كيف تستفيد من تطبيق Rinawi Tech؟</h3>
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <div class="bg-slate-50 p-3 rounded-2xl"><b class="text-blue-700 block mb-0.5">1. تصفّح واطلب</b>تصفّح الموبايلات والتشريجات واطلب بضغطة زر.</div>
              <div class="bg-slate-50 p-3 rounded-2xl"><b class="text-emerald-700 block mb-0.5">2. اجمع كاش باك وأختام</b>فعّل بطاقتك برقمك واجمع رصيداً وأختاماً بكل زيارة.</div>
              <div class="bg-slate-50 p-3 rounded-2xl"><b class="text-violet-700 block mb-0.5">3. تابع صيانتك</b>اعرف حالة جهازك وكفالتك الرقمية لحظة بلحظة.</div>
              <div class="bg-slate-50 p-3 rounded-2xl"><b class="text-amber-700 block mb-0.5">4. اصرف رصيدك</b>استخدم رصيدك كخصم مباشر على الإكسسوارات والخدمات.</div>
            </div>
            ${settings.location?.mapsUrl ? `<a href="${esc(settings.location.mapsUrl)}" target="_blank" class="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black">📍 موقع محل Rinawi Tech على خرائط Google</a>` : ''}
          </div>
          <div class="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-2">
            <h3 class="font-black text-slate-900 text-sm mb-2">❓ الأسئلة الشائعة</h3>
            <details class="bg-slate-50 rounded-xl p-2.5 text-xs"><summary class="font-bold cursor-pointer">كيف أجمع وأصرف الكاش باك؟</summary><p class="text-slate-600 mt-1.5">كل فاتورة مسجلة برقمك تضيف نسبة كاش باك لبطاقتك تلقائياً، وعند الوصول للحد الأدنى يمكنك خصم الرصيد مباشرة في المحل أو من السلة.</p></details>
            <details class="bg-slate-50 rounded-xl p-2.5 text-xs"><summary class="font-bold cursor-pointer">كيف أدفع عبر Whish Money؟</summary><p class="text-slate-600 mt-1.5">حوّل على رقم Whish الخاص بالمحل (${esc(settings.whishNumber || '76426252')}) وأرسل لقطة التحويل عبر واتساب للتأكيد الفوري.</p></details>
            <details class="bg-slate-50 rounded-xl p-2.5 text-xs"><summary class="font-bold cursor-pointer">كيف يعمل كارت الأختام؟</summary><p class="text-slate-600 mt-1.5">أظهر الـ QR الخاص ببطاقتك للكاشير في كل زيارة لتحصل على ختم، وعند إكمال ${target} أختام تحصل على: ${esc(stCfg.rewardText)}.</p></details>
          </div>
        </div>`;

      host.innerHTML = html;
      document.body.appendChild(host);

      document.getElementById('v29ProxBtn')?.addEventListener('click', async () => {
        if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
        localStorage.setItem('rinawi_prox_optin', '1');
        localStorage.removeItem('rinawi_prox_last');
        checkProximity(settings.location, cust);
        alert('تم تفعيل ترحيب القرب من المحل ✓ سيظهر لك تنبيه تلقائي عند فتح الموقع بالقرب من Rinawi Tech.');
      });

      document.getElementById('v29BdayBtn')?.addEventListener('click', async () => {
        const val = prompt('أدخل تاريخ ميلادك (مثال: 2000-05-14):', cust?.birthday || '');
        if (!val || !sess) return;
        await fetch(API + '/api/customer/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': sess.token },
          body: JSON.stringify({ phone: sess.phone, birthday: val.trim() }),
        });
        alert('تم حفظ تاريخ ميلادك بنجاح 🎂');
        location.reload();
      });

      document.getElementById('v29OpenRevBtn')?.addEventListener('click', async () => {
        const name = cust?.name || prompt('اسمك الكريم:') || '';
        if (!name.trim()) return;
        const stars = Number(prompt('تقييمك من 1 إلى 5 نجوم:', '5')) || 5;
        const comment = prompt('اكتب رأيك باختصار:') || '';
        if (!comment.trim()) return;
        const r = await fetch(API + '/api/customer/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerName: name.trim(), phone: cust?.phone || '', rating: stars, comment: comment.trim() }),
        }).then(x => x.json());
        alert(r.ok ? 'شكراً لتقييمك! سيظهر على الموقع فور مراجعته ⭐' : (r.error || 'حدث خطأ'));
      });
    } catch {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(initV29, 700));
  else setTimeout(initV29, 700);
})();