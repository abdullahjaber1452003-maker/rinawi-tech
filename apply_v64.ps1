$utf8 = New-Object System.Text.UTF8Encoding($false)

# --- 1. Update worker.js ---
$wk = [System.IO.File]::ReadAllText("$PWD\worker.js", $utf8)

$delivDefault = @'
  if (!db.settings.lbpRate || Number(db.settings.lbpRate) <= 0) db.settings.lbpRate = 89500;
  if (!db.settings.delivery || typeof db.settings.delivery !== 'object') {
    db.settings.delivery = {
      enabled: true,
      shopLat: '',
      shopLng: '',
      zones: [
        { id: 'near', label: '\u0642\u0631\u064a\u0628 (0\u20135 \u0643\u0645)', maxKm: 5, feeUsd: 2, costUsd: 1.5 },
        { id: 'mid', label: '\u0645\u062a\u0648\u0633\u0637 (5\u201315 \u0643\u0645)', maxKm: 15, feeUsd: 3, costUsd: 2.5 },
        { id: 'far', label: '\u0628\u0639\u064a\u062f (+15 \u0643\u0645)', maxKm: 999, feeUsd: 5, costUsd: 4 }
      ]
    };
  }
'@.TrimEnd()
$wk = $wk.Replace("  if (!db.settings.lbpRate || Number(db.settings.lbpRate) <= 0) db.settings.lbpRate = 89500;", $delivDefault)

$delivSave = @'
          if (body.lbpRate !== undefined && Number(body.lbpRate) > 0) {
            db.settings.lbpRate = Math.round(Number(body.lbpRate));
          }
          if (body.delivery && typeof body.delivery === 'object') {
            db.settings.delivery = {
              enabled: body.delivery.enabled !== false,
              shopLat: String(body.delivery.shopLat || '').trim(),
              shopLng: String(body.delivery.shopLng || '').trim(),
              zones: Array.isArray(body.delivery.zones) && body.delivery.zones.length ? body.delivery.zones.slice(0, 6).map((z, i) => ({
                id: String(z.id || ('z' + i)),
                label: String(z.label || '').trim() || ('\u0645\u0646\u0637\u0642\u0629 ' + (i + 1)),
                maxKm: Math.max(1, Number(z.maxKm) || 999),
                feeUsd: Math.max(0, Number(z.feeUsd) || 0),
                costUsd: Math.max(0, Number(z.costUsd) || 0)
              })) : db.settings.delivery.zones
            };
          }
'@.TrimEnd()
$wk = $wk.Replace("          if (body.lbpRate !== undefined && Number(body.lbpRate) > 0) {`n            db.settings.lbpRate = Math.round(Number(body.lbpRate));`n          }", $delivSave)

# Expand bulk-price-markup to support Alfa/Touch/Ushare too
$mkOldPat = '(?s)const matchTarget = \(p\) => \{.*?\n\s*\};'
$mkNew = @'
const matchTarget = (p) => {
            const n = String(p?.name || '');
            const txt = n + ' ' + String(p?.specs || '');
            const isUsh = /ushare|\u064a\u0648\u0634\u064a\u0631/i.test(txt);
            const isAlfa = /alfa|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627/i.test(txt) && !isUsh;
            const isTouch = /touch|\u062a\u0627\u062a\u0634|mtc/i.test(txt);
            const isNet = p.category === '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a' || isUsh || isAlfa || isTouch;
            if (target === '__IMPORTED__') return !isNet && /thetechfreaks\.store/i.test(String(p.image || ''));
            if (target === '__STORE_ONLY__') return !isNet;
            if (target === '__ALFA__') return isAlfa;
            if (target === '__ALFA_GIFT__') return isAlfa && !/alfa\s*go|\u0623\u0644\u0641\u0627 \u062c\u0648|night|5x5|\u0644\u064a\u0644|booster|20\s*min|20\s*\u062f\u0642\u064a\u0642\u0629|unlimited|\u0633\u0627\u0639\u062a\u064a\u0646|3 \u0623\u0634\u0647\u0631|\u0634\u0647\u0631\u064a\u0646|weekly|\u0623\u0633\u0628\u0648\u0639\u064a|whatsapp|\u0648\u0627\u062a\u0633\u0627\u0628/i.test(txt) && !(/\u062a\u0634\u0631\u064a\u062c|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__ALFA_BOOSTER__') return isAlfa && /booster|20\s*min|20\s*\u062f\u0642\u064a\u0642\u0629|\u062f\u0642\u0627\u0626\u0642|unlimited|\u0633\u0627\u0639\u062a\u064a\u0646/i.test(txt) && !/night|\u0644\u064a\u0644/i.test(txt);
            if (target === '__ALFA_RECHARGE__') return isAlfa && /\u062a\u0634\u0631\u064a\u062c|voucher|recharge|\u0631\u0635\u064a\u062f/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__TOUCH__') return isTouch;
            if (target === '__TOUCH_MAGIC__') return isTouch && !/whatsapp|\u0648\u0627\u062a\u0633\u0627\u0628|daily|2-days|4-days|weekly|\u064a\u0648\u0645\u064a|\u0623\u0633\u0628\u0648\u0639\u064a|\u064a\u0648\u0645\u064a\u0646|4 \u0623\u064a\u0627\u0645/i.test(txt) && !(/\u062a\u0634\u0631\u064a\u062c|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__TOUCH_RECHARGE__') return isTouch && /\u062a\u0634\u0631\u064a\u062c|voucher|recharge|\u0631\u0635\u064a\u062f/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__USHARE__') return isUsh;
            return p.category === target;
          };
'@.Trim()
# Replace only inside bulk-price-markup
$idxMarkup = $wk.IndexOf("'/api/admin/products/bulk-price-markup'")
if ($idxMarkup -gt 0) {
  $before = $wk.Substring(0, $idxMarkup)
  $after = $wk.Substring($idxMarkup)
  $after = [regex]::Replace($after, $mkOldPat, $mkNew, 1)
  $wk = $before + $after
}

# Support delivery on customer orders
$ordOld = "const total = Number(items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));"
$ordNew = @'
const deliv = body.delivery && body.delivery.mode === 'delivery' ? body.delivery : null;
        const deliveryFee = deliv ? Math.max(0, Number(deliv.feeUsd) || 0) : 0;
        const deliveryCost = deliv ? Math.max(0, Number(deliv.costUsd) || 0) : 0;
        const subtotal = Number(items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
        const total = Number((subtotal + deliveryFee).toFixed(2));
'@.Trim()
$wk = $wk.Replace($ordOld, $ordNew)
$wk = $wk.Replace(
  "total,`n          paidFromBalance,",
  "subtotal,`n          deliveryFee,`n          deliveryCost,`n          deliveryInfo: deliv ? { label: String(deliv.zoneLabel || ''), distanceKm: deliv.distanceKm || null } : null,`n          total,`n          paidFromBalance,"
)
[System.IO.File]::WriteAllText("$PWD\worker.js", $wk, $utf8)

# --- 2. Update admin.html ---
$adm = [System.IO.File]::ReadAllText("$PWD\admin.html", $utf8)
$adm = $adm -replace "APP_VERSION\s*=\s*'63'", "APP_VERSION = '64'" `
            -replace "'v63'", "'v64'" `
            -replace '>v63<', '>v64<' `
            -replace '\?v=63', '?v=64'

# Move supplier sync bar to ONLY show inside sec === 'other'
$supBarPat = '(?s)<div class="bg-white rounded-2xl border border-indigo-200 shadow-sm p-3\.5 mb-4 flex flex-wrap items-center justify-between gap-2">.*?</div>\s*\n\s*<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-4">'
$supBarRep = @'
<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-4">
'@.Trim()
$adm = [regex]::Replace($adm, $supBarPat, $supBarRep)

$supBarInside = @'
${sec === 'other' ? `<div class="bg-white rounded-2xl border border-indigo-200 shadow-sm p-3.5 mb-3 flex flex-wrap items-center justify-between gap-2"><div class="text-xs"><b class="text-indigo-950 block">\ud83d\udd14 \u062a\u0646\u0628\u064a\u0647\u0627\u062a \u0627\u0644\u0645\u0648\u0627\u0642\u0639 \u0627\u0644\u0645\u0633\u062a\u0648\u0631\u062f \u0645\u0646\u0647\u0627 (thetechfreaks.store)</b><span id="supSyncStatusTxt" class="text-[11px] text-slate-500">${db.settings?.supplierSync?.checkedAt ? ('\u0622\u062e\u0631 \u0641\u062d\u0635: ' + String(db.settings.supplierSync.checkedAt).slice(0,16).replace('T',' ') + ' \u2022 \u0646\u0641\u062f: ' + (db.settings.supplierSync.outCount||0) + ' \u2022 \u062c\u062f\u064a\u062f: ' + (db.settings.supplierSync.newCount||0)) : '\u0627\u0636\u063a\u0637 \u0644\u0641\u062d\u0635 \u0627\u0644\u0645\u0646\u062a\u062c\u0627\u062a \u0627\u0644\u062a\u064a \u0646\u0641\u062f\u062a \u0623\u0648 \u0623\u0636\u064a\u0641\u062a \u062c\u062f\u064a\u062f\u0627\u064b'}</span></div><button type="button" id="checkSupplierSyncBtn" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">\ud83d\udd04 \u0641\u062d\u0635 \u0648\u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0645\u062e\u0632\u0648\u0646 \u0645\u0646 \u0627\u0644\u0645\u0648\u0642\u0639</button></div>` : ''}
        ${importBarHtml}
'@.Trim()
$adm = $adm.Replace('        ${importBarHtml}', $supBarInside)

# Scope #bulkPriceTarget strictly to open section
$priceTargetPat = '(?s)<select id="bulkPriceTarget"[^>]*>.*?</select>'
$priceTargetRep = @'
<select id="bulkPriceTarget" class="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-900">
                  ${sec === 'alfa' ? `
                    <option value="__ALFA__">\ud83d\udd34 \u0623\u0644\u0641\u0627 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Alfa)</option>
                    <option value="__ALFA_GIFT__">\ud83c\udf81 \u0623\u0644\u0641\u0627 \u062c\u064a\u0641\u062a</option>
                    <option value="__ALFA_BOOSTER__">\u26a1 \u0623\u0644\u0641\u0627 \u0628\u0648\u0633\u062a\u0631</option>
                    <option value="__ALFA_RECHARGE__">\ud83d\udcb3 \u062a\u0634\u0631\u064a\u062c \u0623\u0644\u0641\u0627</option>
                  ` : sec === 'touch' ? `
                    <option value="__TOUCH__">\ud83d\udd35 \u062a\u0627\u062a\u0634 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Touch)</option>
                    <option value="__TOUCH_MAGIC__">\ud83d\udcf6 \u062a\u0627\u062a\u0634 \u0634\u0647\u0631\u064a Magic</option>
                    <option value="__TOUCH_RECHARGE__">\ud83d\udcb3 \u062a\u0634\u0631\u064a\u062c \u062a\u0627\u062a\u0634</option>
                  ` : sec === 'ushare' ? `
                    <option value="__USHARE__">\ud83c\udf10 \u064a\u0648\u0634\u064a\u0631 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Ushare)</option>
                  ` : `
                    <option value="__IMPORTED__">\ud83d\uded2 \u0643\u0644 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0633\u062a\u0648\u0631\u062f\u0629 (thetechfreaks)</option>
                    <option value="__STORE_ONLY__">\ud83d\udcf1 \u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631</option>
                    ${getStoreCats().filter(c => c !== '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a').map(c => `<option value="${escapeHtml(c)}" ${state.prodCatFilter === c ? 'selected' : ''}>\ud83d\udce6 ${escapeHtml(c)}</option>`).join('')}
                  `}
                </select>
'@.Trim()
$adm = [regex]::Replace($adm, $priceTargetPat, $priceTargetRep)

# Hide store-category dropdown inside Alfa/Touch/Ushare
$adm = $adm.Replace(
  '<select id="prodCatFilterSel" class="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs">',
  '<select id="prodCatFilterSel" class="${sec === ''other'' ? '''' : ''hidden ''}px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs">'
)

# Add Delivery Settings card in Banner/Settings tab
$delivSettingsCard = @'
        <div class="max-w-2xl saas-card rounded-2xl p-6 space-y-4 mt-5 border-emerald-200">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900">\ud83d\ude9a \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u062f\u064a\u0644\u064a\u0641\u0631\u064a \u062d\u0633\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629</h3>
              <p class="text-xs text-slate-500">\u062a\u0638\u0647\u0631 \u0644\u0644\u0632\u0628\u0648\u0646 \u0639\u0646\u062f \u0637\u0644\u0628 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 (\u063a\u064a\u0631 \u0627\u0644\u062a\u0634\u0631\u064a\u062c\u0627\u062a) \u0648\u0641\u064a \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629</p>
            </div>
            <button type="button" id="detectShopGpsBtn" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold">\ud83d\udccd \u062a\u062d\u062f\u064a\u062f \u0645\u0648\u0642\u0639 \u0627\u0644\u0645\u062d\u0644 (GPS)</button>
          </div>
          <form id="delivCfgForm" class="space-y-3">
            <div class="grid grid-cols-2 gap-2">
              <input id="dlvLat" type="text" value="${escapeHtml(db.settings?.delivery?.shopLat || '')}" placeholder="\u062e\u0637 \u0627\u0644\u0639\u0631\u0636 (Lat)" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-num" />
              <input id="dlvLng" type="text" value="${escapeHtml(db.settings?.delivery?.shopLng || '')}" placeholder="\u062e\u0637 \u0627\u0644\u0637\u0648\u0644 (Lng)" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-num" />
            </div>
            <div class="space-y-2">
              ${(db.settings?.delivery?.zones || [{id:'near',label:'\u0642\u0631\u064a\u0628 (0\u20135 \u0643\u0645)',maxKm:5,feeUsd:2,costUsd:1.5},{id:'mid',label:'\u0645\u062a\u0648\u0633\u0637 (5\u201315 \u0643\u0645)',maxKm:15,feeUsd:3,costUsd:2.5},{id:'far',label:'\u0628\u0639\u064a\u062f (+15 \u0643\u0645)',maxKm:999,feeUsd:5,costUsd:4}]).map((z, i) => `
                <div class="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-xl border border-slate-200">
                  <input data-dz-lbl="${i}" type="text" value="${escapeHtml(z.label)}" class="col-span-5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold" />
                  <input data-dz-km="${i}" type="number" step="any" value="${z.maxKm}" title="\u0623\u0642\u0635\u0649 \u0645\u0633\u0627\u0641\u0629 \u0643\u0645" class="col-span-2 px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-num text-center" />
                  <input data-dz-fee="${i}" type="number" step="any" value="${z.feeUsd}" title="\u0631\u0633\u0648\u0645 \u0627\u0644\u0632\u0628\u0648\u0646 $" class="col-span-2 px-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-num font-bold text-center" />
                  <input data-dz-cost="${i}" type="number" step="any" value="${z.costUsd || 0}" title="\u0627\u0644\u0643\u0644\u0641\u0629 \u0639\u0644\u064a\u0646\u0627 $" class="col-span-3 px-2 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-xs font-num text-center" />
                </div>
              `).join('')}
              <div class="grid grid-cols-12 gap-2 text-[10px] text-slate-400 px-2 font-bold">
                <span class="col-span-5">\u0627\u0644\u0645\u0646\u0637\u0642\u0629 / \u0627\u0644\u0645\u0633\u0627\u0641\u0629</span><span class="col-span-2 text-center">\u0643\u0645</span><span class="col-span-2 text-center">\u0639\u0627\u0644\u0632\u0628\u0648\u0646 $</span><span class="col-span-3 text-center">\u0643\u0644\u0641\u0629 \u0639\u0644\u064a\u0646\u0627 $</span>
              </div>
            </div>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">\u062d\u0641\u0638 \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u062f\u064a\u0644\u064a\u0641\u0631\u064a</button>
          </form>
        </div>
        <div class="max-w-2xl saas-card rounded-2xl p-6 space-y-4 mt-5 border-blue-200">
'@.Trim()
$adm = $adm.Replace('<div class="max-w-2xl saas-card rounded-2xl p-6 space-y-4 mt-5 border-blue-200">', $delivSettingsCard)

# Bind delivCfgForm & detectShopGpsBtn + Quick Invoice Delivery injector
$bindBnrHook = "function bindBannerTab() {"
$bindBnrAdd = @'
function bindBannerTab() {
      document.getElementById('detectShopGpsBtn')?.addEventListener('click', () => {
        if (!navigator.geolocation) return showToast('GPS \u063a\u064a\u0631 \u0645\u062f\u0639\u0648\u0645', 'error');
        navigator.geolocation.getCurrentPosition(pos => {
          document.getElementById('dlvLat').value = pos.coords.latitude.toFixed(6);
          document.getElementById('dlvLng').value = pos.coords.longitude.toFixed(6);
          showToast('\u2713 \u062a\u0645 \u062a\u062d\u062f\u064a\u062f \u0625\u062d\u062f\u0627\u062b\u064a\u0627\u062a \u0627\u0644\u0645\u062d\u0644', 'success');
        }, () => showToast('\u062a\u0639\u0630\u0651\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u0645\u0648\u0642\u0639', 'error'));
      });
      document.getElementById('delivCfgForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const curZ = state.db.settings?.delivery?.zones || [{id:'near'},{id:'mid'},{id:'far'}];
        const zones = curZ.map((z, i) => ({
          id: z.id || ('z' + i),
          label: document.querySelector(`[data-dz-lbl="${i}"]`)?.value.trim() || z.label,
          maxKm: Number(document.querySelector(`[data-dz-km="${i}"]`)?.value) || 999,
          feeUsd: Number(document.querySelector(`[data-dz-fee="${i}"]`)?.value) || 0,
          costUsd: Number(document.querySelector(`[data-dz-cost="${i}"]`)?.value) || 0
        }));
        await adminApi('/api/admin/settings', 'PUT', {
          delivery: { enabled: true, shopLat: document.getElementById('dlvLat').value.trim(), shopLng: document.getElementById('dlvLng').value.trim(), zones }
        });
        showToast('\u2713 \u062a\u0645 \u062d\u0641\u0638 \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u062f\u064a\u0644\u064a\u0641\u0631\u064a', 'success');
        await loadAdminState();
      });
'@.Trim()
$adm = $adm.Replace($bindBnrHook, $bindBnrAdd)

# Inject Delivery option into Quick Invoice modal automatically
$qiHook = "document.getElementById('modalOverlay').addEventListener('click'"
$qiObserver = @'
    new MutationObserver(() => {
      const amtEl = document.getElementById('qiAmt');
      if (!amtEl || document.getElementById('qiDlvSel')) return;
      const zones = state.db?.settings?.delivery?.zones || [{id:'near',label:'\u0642\u0631\u064a\u0628 (0\u20135 \u0643\u0645)',feeUsd:2},{id:'mid',label:'\u0645\u062a\u0648\u0633\u0637 (5\u201315 \u0643\u0645)',feeUsd:3},{id:'far',label:'\u0628\u0639\u064a\u062f (+15 \u0643\u0645)',feeUsd:5}];
      const box = document.createElement('div');
      box.className = 'p-2.5 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between gap-2 text-xs';
      box.innerHTML = `<span class="font-bold text-blue-900">\ud83d\ude9a \u062f\u064a\u0644\u064a\u0641\u0631\u064a:</span><select id="qiDlvSel" class="flex-1 px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold"><option value="0">\u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644 ($0)</option>${zones.map(z => `<option value="${Number(z.feeUsd)||0}">${escapeHtml(z.label)} (+$${Number(z.feeUsd)||0})</option>`).join('')}</select>`;
      amtEl.parentElement?.insertAdjacentElement('afterend', box);
      let lastFee = 0;
      document.getElementById('qiDlvSel')?.addEventListener('change', (ev) => {
        const fee = Number(ev.target.value) || 0;
        const base = Math.max(0, (Number(amtEl.value) || 0) - lastFee);
        amtEl.value = (base + fee).toFixed(2).replace(/\.00$/, '');
        lastFee = fee;
        amtEl.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }).observe(document.getElementById('modalContent'), { childList: true, subtree: true });
    document.getElementById('modalOverlay').addEventListener('click'
'@.Trim()
$adm = $adm.Replace($qiHook, $qiObserver)
[System.IO.File]::WriteAllText("$PWD\admin.html", $adm, $utf8)

# --- 3. Update index.html (Customer Distance Delivery in Product & Cart Modals) ---
$idx = [System.IO.File]::ReadAllText("$PWD\index.html", $utf8)
$idx = $idx -replace "APP_VERSION\s*=\s*'63'", "APP_VERSION = '64'" `
            -replace "'v63'", "'v64'" `
            -replace '>v63<', '>v64<' `
            -replace '\?v=63', '?v=64'

$delivHelpers = @'
    function getDeliveryCfg() {
      const d = state.data.settings?.delivery;
      const defZones = [
        { id: 'near', label: '\u0642\u0631\u064a\u0628 (0\u20135 \u0643\u0645)', maxKm: 5, feeUsd: 2, costUsd: 1.5 },
        { id: 'mid', label: '\u0645\u062a\u0648\u0633\u0637 (5\u201315 \u0643\u0645)', maxKm: 15, feeUsd: 3, costUsd: 2.5 },
        { id: 'far', label: '\u0628\u0639\u064a\u062f (+15 \u0643\u0645)', maxKm: 999, feeUsd: 5, costUsd: 4 }
      ];
      return {
        enabled: d?.enabled !== false,
        shopLat: Number(d?.shopLat) || 0,
        shopLng: Number(d?.shopLng) || 0,
        zones: Array.isArray(d?.zones) && d.zones.length ? d.zones : defZones
      };
    }
    function haversineKm(lat1, lon1, lat2, lon2) {
      const R = 6371, toRad = x => x * Math.PI / 180;
      const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
      const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
    function isAccessoryItem(item) {
'@.Trim()
$idx = $idx.Replace("    function isAccessoryItem(item) {", $delivHelpers)

# Pass delivery object in submitDirectOrder
$idx = $idx.Replace(
  "async function submitDirectOrder(items, customWaMsg, openWhatsAppImmediately = false, useBalanceAmount = 0) {",
  "async function submitDirectOrder(items, customWaMsg, openWhatsAppImmediately = false, useBalanceAmount = 0, delivery = null) {"
)
$idx = $idx.Replace(
  "body: JSON.stringify({ phone: state.session.phone, items, useBalanceAmount })",
  "body: JSON.stringify({ phone: state.session.phone, items, useBalanceAmount, delivery })"
)

# Add delivery UI inside openProductModal for non-telecom products
$pmHook = '<div class="space-y-2">'
$pmDlvBox = @'
          ${isAccessoryItem(p) && !out ? (() => {
            const dCfg = getDeliveryCfg();
            return `
              <div id="prodDlvWrap" class="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                  <button type="button" data-dlv-mode="pickup" class="dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black bg-blue-700 text-white">\ud83c\udfea \u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644 ($0)</button>
                  <button type="button" data-dlv-mode="delivery" class="dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black text-slate-600">\ud83d\ude9a \u062a\u0648\u0635\u064a\u0644 \u062f\u064a\u0644\u064a\u0641\u0631\u064a</button>
                </div>
                <div id="prodDlvZonesBox" class="hidden space-y-2">
                  ${(dCfg.shopLat && dCfg.shopLng) ? `<button type="button" id="prodDlvGpsBtn" class="w-full py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-blue-800 text-[11px] font-bold">\ud83d\udccd \u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0639\u0628\u0631 GPS</button>` : ''}
                  <div class="grid grid-cols-3 gap-1.5">
                    ${dCfg.zones.map((z, zi) => `<button type="button" data-dlv-zi="${zi}" class="dlv-zone-btn p-2 rounded-xl border text-center transition ${zi === 0 ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'}"><div class="text-[10px] font-bold leading-tight">${escapeHtml(z.label)}</div><div class="font-num text-xs font-black mt-0.5">+$${Number(z.feeUsd)||0}</div></button>`).join('')}
                  </div>
                  <div id="prodDlvTotalLine" class="flex justify-between items-center text-xs font-black text-blue-900 bg-sky-50 px-3 py-2 rounded-xl border border-sky-200"></div>
                </div>
              </div>
            `;
          })() : ''}
          <div class="space-y-2">
'@.Trim()
$idx = $idx.Replace("          <div class=""space-y-2"">`n            `${out", $pmDlvBox + "`n            `${out")

$pmBindHook = "document.getElementById('modalOrderNowBtn')?.addEventListener('click', async () => {"
$pmDlvBind = @'
      let prodDlvState = { mode: 'pickup', zoneIdx: 0, distanceKm: null };
      const dCfgM = getDeliveryCfg();
      const syncProdDlvUI = () => {
        const z = dCfgM.zones[prodDlvState.zoneIdx] || dCfgM.zones[0];
        const fee = prodDlvState.mode === 'delivery' ? (Number(z?.feeUsd) || 0) : 0;
        const totEl = document.getElementById('prodDlvTotalLine');
        if (totEl) totEl.innerHTML = `<span>\u0627\u0644\u0645\u062c\u0645\u0648\u0639 \u0645\u0639 \u0627\u0644\u062f\u064a\u0644\u064a\u0641\u0631\u064a:</span><span class="font-num">${formatPrice(curPrice() + fee)}</span>`;
      };
      document.querySelectorAll('.dlv-mode-btn').forEach(mb => mb.addEventListener('click', () => {
        prodDlvState.mode = mb.dataset.dlvMode;
        document.querySelectorAll('.dlv-mode-btn').forEach(x => x.className = 'dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black ' + (x.dataset.dlvMode === prodDlvState.mode ? 'bg-blue-700 text-white' : 'text-slate-600'));
        document.getElementById('prodDlvZonesBox')?.classList.toggle('hidden', prodDlvState.mode !== 'delivery');
        syncProdDlvUI();
      }));
      document.querySelectorAll('.dlv-zone-btn').forEach(zb => zb.addEventListener('click', () => {
        prodDlvState.zoneIdx = Number(zb.dataset.dlvZi) || 0;
        document.querySelectorAll('.dlv-zone-btn').forEach(x => x.className = 'dlv-zone-btn p-2 rounded-xl border text-center transition ' + (Number(x.dataset.dlvZi) === prodDlvState.zoneIdx ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'));
        syncProdDlvUI();
      }));
      document.getElementById('prodDlvGpsBtn')?.addEventListener('click', () => {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(pos => {
          const km = haversineKm(dCfgM.shopLat, dCfgM.shopLng, pos.coords.latitude, pos.coords.longitude);
          prodDlvState.distanceKm = Number(km.toFixed(1));
          const zi = dCfgM.zones.findIndex(z => km <= (Number(z.maxKm) || 999));
          prodDlvState.zoneIdx = zi >= 0 ? zi : dCfgM.zones.length - 1;
          document.querySelectorAll('.dlv-zone-btn').forEach(x => x.className = 'dlv-zone-btn p-2 rounded-xl border text-center transition ' + (Number(x.dataset.dlvZi) === prodDlvState.zoneIdx ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'));
          showToast(`\u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0627\u0644\u0645\u0642\u062f\u0651\u0631\u0629: ${prodDlvState.distanceKm} \u0643\u0645`, 'info');
          syncProdDlvUI();
        });
      });
      syncProdDlvUI();

      document.getElementById('modalOrderNowBtn')?.addEventListener('click', async () => {
'@.Trim()
$idx = $idx.Replace($pmBindHook, $pmDlvBind)
$idx = $idx.Replace(
  "const ok = await submitDirectOrder([{ id: p.id, name: finalName, price: finalPrice, cashback: p.cashback, qty: 1 }], ``\u0645\u0631\u062d\u0628\u0627\u064b Rinawi Tech\u060c \u0623\u0631\u063a\u0628 \u0628\u0637\u0644\u0628 \u0627\u0644\u0645\u0646\u062a\u062c:\n\u2022 `${finalName}\n\u2022 \u0627\u0644\u0633\u0639\u0631: `${formatUSD(finalPrice)}``, false, useBal);",
  "const zObj = dCfgM.zones[prodDlvState.zoneIdx] || dCfgM.zones[0]; const dlvPayload = (isAccessoryItem(p) && prodDlvState.mode === 'delivery') ? { mode: 'delivery', zoneId: zObj.id, zoneLabel: zObj.label, distanceKm: prodDlvState.distanceKm, feeUsd: Number(zObj.feeUsd)||0, costUsd: Number(zObj.costUsd)||0 } : { mode: 'pickup', feeUsd: 0 }; const dlvNote = dlvPayload.mode === 'delivery' ? `\n\u2022 \u062f\u064a\u0644\u064a\u0641\u0631\u064a: ${dlvPayload.zoneLabel} (+$${dlvPayload.feeUsd})` : ''; const ok = await submitDirectOrder([{ id: p.id, name: finalName, price: finalPrice, cashback: p.cashback, qty: 1 }], ``\u0645\u0631\u062d\u0628\u0627\u064b Rinawi Tech\u060c \u0623\u0631\u063a\u0628 \u0628\u0637\u0644\u0628 \u0627\u0644\u0645\u0646\u062a\u062c:\n\u2022 `${finalName}\n\u2022 \u0627\u0644\u0633\u0639\u0631: `${formatUSD(finalPrice)}`${dlvNote}``, false, useBal, dlvPayload);"
)
[System.IO.File]::WriteAllText("$PWD\index.html", $idx, $utf8)

# --- 4. Update version across remaining JS/JSON ---
foreach ($fn in @('v30_admin.js', 'v30_customer.js', 'v36_debts.js', 'sw.js')) {
  $p = "$PWD\$fn"
  if (Test-Path $p) {
    $c = [System.IO.File]::ReadAllText($p, $utf8)
    $c = $c -replace "'v63'", "'v64'" -replace '\?v=63', '?v=64' -replace 'rinawi-pwa-v63', 'rinawi-pwa-v64'
    [System.IO.File]::WriteAllText($p, $c, $utf8)
  }
}
[System.IO.File]::WriteAllText("$PWD\version.json", '{"v":"64"}', $utf8)

git add -A
git commit -m "v64: strict section isolation + distance-based delivery pricing in store, orders & invoices"
git push origin main
$wk | Set-Clipboard
Write-Host "V64 PUSHED + worker.js COPIED TO CLIPBOARD!" -ForegroundColor Green