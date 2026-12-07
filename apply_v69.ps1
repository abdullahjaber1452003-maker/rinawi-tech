$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$idxPath = Join-Path (Get-Location) "index.html"
$ic = [System.IO.File]::ReadAllText($idxPath, $utf8NoBom)

$ic = $ic.Replace('<h1 id="hdrShopName" class="font-num font-extrabold text-base sm:text-lg tracking-tight text-slate-900 truncate">Rinawi Tech</h1>', '<h1 id="hdrShopName" class="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 truncate">&#x0631;&#x064a;&#x0646;&#x0627;&#x0648;&#x064a; &#x062a;&#x0643;</h1>')
$ic = $ic.Replace("if (hn && state.data.settings?.shopName) hn.textContent = state.data.settings.shopName;", "if (hn && state.data.settings?.shopName && state.data.settings.shopName !== 'Rinawi Tech') hn.textContent = state.data.settings.shopName;")

$idxStyleAnchor = "@keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }"
$idxSaasCss = "@keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }`n    body { background-color: #f8fafc !important; }`n    .clean-card { background: #ffffff !important; border: 1px solid #e2e8f0 !important; border-radius: 1.25rem !important; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04) !important; }`n    .vip-card { background: radial-gradient(circle at 15% 20%, rgba(56, 189, 248, 0.22), transparent 48%), linear-gradient(135deg, #0f172a 0%, #1e293b 62%, #0f172a 100%) !important; border: 1px solid #1e293b !important; box-shadow: 0 14px 30px -14px rgba(15, 23, 42, 0.42) !important; }`n    header { background: rgba(255, 255, 255, 0.96) !important; border-bottom: 1px solid #e2e8f0 !important; }`n    #bottomNav { background: rgba(255, 255, 255, 0.98) !important; border-top: 1px solid #e2e8f0 !important; box-shadow: 0 -4px 18px -10px rgba(15, 23, 42, 0.08) !important; }"
if (-not $ic.Contains("border-radius: 1.25rem !important")) {
  $ic = $ic.Replace($idxStyleAnchor, $idxSaasCss)
}

$prodModalAnchor = '<div class="space-y-2">' + "`r`n" + '            ${out'
if (-not $ic.Contains($prodModalAnchor)) { $prodModalAnchor = '<div class="space-y-2">' + "`n" + '            ${out' }

$prodDlvBox = '${(!out && isAccessoryItem(p) && getDeliveryCfg().enabled) ? (() => {' + "`n" +
'  const dc = getDeliveryCfg();' + "`n" +
'  return `<div id="prodDlvWrap" class="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">' + "`n" +
'    <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-slate-200">' + "`n" +
'      <button type="button" data-dlv-mode="pickup" class="dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black bg-slate-900 text-white">\u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644</button>' + "`n" +
'      <button type="button" data-dlv-mode="delivery" class="dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black text-slate-600">\u062f\u064a\u0644\u064a\u0641\u0631\u064a \u0644\u0644\u0645\u0646\u0632\u0644</button>' + "`n" +
'    </div>' + "`n" +
'    <div id="prodDlvZonesBox" class="hidden space-y-2">' + "`n" +
'      ${(dc.shopLat && dc.shopLng) ? `<button type="button" id="prodDlvGpsBtn" class="w-full py-1.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-blue-800 border border-sky-200 text-[11px] font-black">\u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0639\u0628\u0631 GPS</button>` : ''''}' + "`n" +
'      <div class="grid grid-cols-3 gap-1.5">' + "`n" +
'        ${dc.zones.map((z, zi) => `<button type="button" data-dlv-zi="${zi}" class="dlv-zone-btn p-2 rounded-xl border text-center transition ${zi === 0 ? ''bg-slate-900 text-white border-slate-900'' : ''bg-white text-slate-700 border-slate-200''}"><div class="text-[10px] font-black truncate">${escapeHtml(z.label)}</div><div class="font-num text-[11px] font-extrabold mt-0.5">+${formatPrice(z.feeUsd)}</div></button>`).join('''')}' + "`n" +
'      </div>' + "`n" +
'      <input id="prodDlvAddrIn" type="text" placeholder="\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0623\u0648 \u0623\u0642\u0631\u0628 \u0646\u0642\u0637\u0629 \u062f\u0627\u0644\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)..." class="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800" />' + "`n" +
'    </div>' + "`n" +
'    <div id="prodDlvTotalLine" class="flex items-center justify-between text-xs font-black text-slate-900 pt-1 border-t border-slate-200/80"></div>' + "`n" +
'  </div>`;' + "`n" +
'})() : ''''}' + "`n" + $prodModalAnchor

if (-not $ic.Contains('id="prodDlvWrap"')) {
  if (-not $ic.Contains($prodModalAnchor)) { throw "prodModalAnchor not found" }
  $ic = $ic.Replace($prodModalAnchor, $prodDlvBox)
}

$ic = [regex]::Replace($ic, 'const ok = await submitDirectOrder\(\[\{ id: p\.id, name: finalName, price: finalPrice, cashback: p\.cashback, qty: 1 \}\], `[^`]+`, false, useBal\);', 'const dz = dCfgM.zones[prodDlvState.zoneIdx] || dCfgM.zones[0]; const dlvPayload = (isAccessoryItem(p) && dCfgM.enabled && prodDlvState.mode === "delivery") ? { mode: "delivery", zoneId: dz.id, zoneLabel: dz.label, distanceKm: prodDlvState.distanceKm, feeUsd: Number(dz.feeUsd) || 0, costUsd: Number(dz.costUsd) || 0, address: (document.getElementById("prodDlvAddrIn")?.value || "").trim() } : { mode: "pickup", feeUsd: 0, costUsd: 0 }; const dlvWaTxt = dlvPayload.mode === "delivery" ? ("\n- " + dlvPayload.zoneLabel + " (+" + formatUSD(dlvPayload.feeUsd) + ")") : ""; const ok = await submitDirectOrder([{ id: p.id, name: finalName, price: finalPrice, cashback: p.cashback, qty: 1 }], `\u0645\u0631\u062d\u0628\u0627\u064b \u0631\u064a\u0646\u0627\u0648\u064a \u062a\u0643: ${finalName} (${formatUSD(finalPrice)})${dlvWaTxt}`, false, useBal, dlvPayload);')

$cartAnchor = '<div class="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between text-xs">'
$cartDlvBox = '${(getCartAccTotal() > 0 && getDeliveryCfg().enabled) ? (() => {' + "`n" +
'  const dc = getDeliveryCfg();' + "`n" +
'  return `<div id="cartDlvWrap" class="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">' + "`n" +
'    <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-slate-200">' + "`n" +
'      <button type="button" data-cdlv-mode="pickup" class="cart-dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black bg-slate-900 text-white">\u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644</button>' + "`n" +
'      <button type="button" data-cdlv-mode="delivery" class="cart-dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black text-slate-600">\u062f\u064a\u0644\u064a\u0641\u0631\u064a \u0644\u0644\u0645\u0646\u0632\u0644</button>' + "`n" +
'    </div>' + "`n" +
'    <div id="cartDlvZonesBox" class="hidden space-y-2">' + "`n" +
'      ${(dc.shopLat && dc.shopLng) ? `<button type="button" id="cartDlvGpsBtn" class="w-full py-1.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-blue-800 border border-sky-200 text-[11px] font-black">\u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0639\u0628\u0631 GPS</button>` : ''''}' + "`n" +
'      <div class="grid grid-cols-3 gap-1.5">' + "`n" +
'        ${dc.zones.map((z, zi) => `<button type="button" data-cdlv-zi="${zi}" class="cart-dlv-zone-btn p-2 rounded-xl border text-center transition ${zi === 0 ? ''bg-slate-900 text-white border-slate-900'' : ''bg-white text-slate-700 border-slate-200''}"><div class="text-[10px] font-black truncate">${escapeHtml(z.label)}</div><div class="font-num text-[11px] font-extrabold mt-0.5">+${formatPrice(z.feeUsd)}</div></button>`).join('''')}' + "`n" +
'      </div>' + "`n" +
'      <input id="cartDlvAddrIn" type="text" placeholder="\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0623\u0648 \u0623\u0642\u0631\u0628 \u0646\u0642\u0637\u0629 \u062f\u0627\u0644\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)..." class="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800" />' + "`n" +
'    </div>' + "`n" +
'    <div id="cartDlvTotalLine" class="flex items-center justify-between text-xs font-black text-slate-900 pt-1 border-t border-slate-200/80"></div>' + "`n" +
'  </div>`;' + "`n" +
'})() : ''''}' + "`n" + $cartAnchor

if (-not $ic.Contains('id="cartDlvWrap"')) {
  if (-not $ic.Contains($cartAnchor)) { throw "cartAnchor not found" }
  $ic = $ic.Replace($cartAnchor, $cartDlvBox)
}

$oldCartBind = "document.getElementById('submitCartOrderBtn')?.addEventListener('click', async () => {"
$cartDlvBind = 'let cartDlvState = { mode: "pickup", zoneIdx: 0, distanceKm: null };' + "`n" +
'const cDlvCfg = getDeliveryCfg();' + "`n" +
'const syncCartDlvUI = () => { const z = cDlvCfg.zones[cartDlvState.zoneIdx] || cDlvCfg.zones[0]; const fee = cartDlvState.mode === "delivery" ? (Number(z?.feeUsd) || 0) : 0; const totEl = document.getElementById("cartDlvTotalLine"); if (totEl) totEl.innerHTML = `<span>\u0627\u0644\u0645\u062c\u0645\u0648\u0639 \u0645\u0639 \u0627\u0644\u062f\u064a\u0644\u064a\u0641\u0631\u064a:</span><span class="font-num">${formatPrice(total + fee)}</span>`; };' + "`n" +
'document.querySelectorAll(".cart-dlv-mode-btn").forEach(mb => mb.addEventListener("click", () => { cartDlvState.mode = mb.dataset.cdlvMode; document.querySelectorAll(".cart-dlv-mode-btn").forEach(x => x.className = "cart-dlv-mode-btn py-1.5 rounded-lg text-[11px] font-black " + (x.dataset.cdlvMode === cartDlvState.mode ? "bg-slate-900 text-white" : "text-slate-600")); document.getElementById("cartDlvZonesBox")?.classList.toggle("hidden", cartDlvState.mode !== "delivery"); syncCartDlvUI(); }));' + "`n" +
'document.querySelectorAll(".cart-dlv-zone-btn").forEach(zb => zb.addEventListener("click", () => { cartDlvState.zoneIdx = Number(zb.dataset.cdlvZi) || 0; document.querySelectorAll(".cart-dlv-zone-btn").forEach(x => x.className = "cart-dlv-zone-btn p-2 rounded-xl border text-center transition " + (Number(x.dataset.cdlvZi) === cartDlvState.zoneIdx ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200")); syncCartDlvUI(); }));' + "`n" +
'document.getElementById("cartDlvGpsBtn")?.addEventListener("click", () => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(pos => { const km = haversineKm(cDlvCfg.shopLat, cDlvCfg.shopLng, pos.coords.latitude, pos.coords.longitude); cartDlvState.distanceKm = Number(km.toFixed(1)); const zi = cDlvCfg.zones.findIndex(z => km <= (Number(z.maxKm) || 999)); cartDlvState.zoneIdx = zi >= 0 ? zi : cDlvCfg.zones.length - 1; document.querySelectorAll(".cart-dlv-zone-btn").forEach(x => x.className = "cart-dlv-zone-btn p-2 rounded-xl border text-center transition " + (Number(x.dataset.cdlvZi) === cartDlvState.zoneIdx ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200")); showToast(`${cartDlvState.distanceKm} km`, "info"); syncCartDlvUI(); }); });' + "`n" +
'syncCartDlvUI();' + "`n" + $oldCartBind

if (-not $ic.Contains("let cartDlvState")) {
  $ic = $ic.Replace($oldCartBind, $cartDlvBind)
  $ic = $ic.Replace("const ok = await submitDirectOrder(items, waMsg, false, useBal);", 'const cz = cDlvCfg.zones[cartDlvState.zoneIdx] || cDlvCfg.zones[0]; const cDlvPayload = (getCartAccTotal() > 0 && cDlvCfg.enabled && cartDlvState.mode === "delivery") ? { mode: "delivery", zoneId: cz.id, zoneLabel: cz.label, distanceKm: cartDlvState.distanceKm, feeUsd: Number(cz.feeUsd) || 0, costUsd: Number(cz.costUsd) || 0, address: (document.getElementById("cartDlvAddrIn")?.value || "").trim() } : { mode: "pickup", feeUsd: 0, costUsd: 0 }; const ok = await submitDirectOrder(items, waMsg, false, useBal, cDlvPayload);')
}

[System.IO.File]::WriteAllText($idxPath, $ic, $utf8NoBom)

$admPath = Join-Path (Get-Location) "admin.html"
$ac = [System.IO.File]::ReadAllText($admPath, $utf8NoBom)
$admCssExtra = ".saas-card h3, .saas-card h4 { letter-spacing: -0.01em; }`n    main .rounded-3xl { border-radius: 1rem !important; }`n    main .shadow-xl, main .shadow-lg { box-shadow: 0 2px 10px -3px rgba(15, 23, 42, 0.08) !important; }`n    ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }"
if (-not $ac.Contains("letter-spacing: -0.01em")) {
  $ac = $ac.Replace("::-webkit-scrollbar-thumb:hover { background: #94a3b8; }", $admCssExtra)
  [System.IO.File]::WriteAllText($admPath, $ac, $utf8NoBom)
}

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68)', 'v69'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68)'", "APP_VERSION = '69'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68)"?', '"v": "69"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68)"?', '"version": "69"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v69: mobile SaaS redesign + arabic header + distance delivery UI + admin polish"
git push origin main
Write-Host "V69 PUSHED SUCCESSFULLY!" -ForegroundColor Green
