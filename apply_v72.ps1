$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$wkPath = Join-Path (Get-Location) "worker.js"
if (Test-Path $wkPath) {
  $wc = [System.IO.File]::ReadAllText($wkPath, $utf8NoBom)
  $wc = [regex]::Replace($wc, 'if\s*\(\s*!?\s*Number\.isFinite\(val\)\s*\|\|\s*val\s*<=?\s*0\s*\)', 'if (!Number.isFinite(val))')
  $wc = $wc.Replace('if (val <= 0)', 'if (!Number.isFinite(val))')
  if ($wc.Contains('/api/admin/products/bulk-price-markup') -and -not $wc.Contains('p.basePrice')) {
    $wc = [regex]::Replace($wc, '(const\s+curP\s*=\s*Number\(p\.price\)\s*\|\|\s*0;)', "if (!p.basePrice) p.basePrice = Number(p.price) || 0;`n          const curP = Number(p.basePrice) || 0;")
    $wc = [regex]::Replace($wc, '(p\.price\s*=\s*Number\([^;]+;)', "if (!p.basePrice) p.basePrice = Number(p.price) || 0;`n          const baseP = Number(p.basePrice) || 0;`n          p.price = Math.max(0.5, Math.round((mode === 'percent' ? baseP * (1 + val / 100) : baseP + val) * 100) / 100);")
  }
  if ($wc.Contains('/api/admin/products/sync-thetechfreaks') -and -not $wc.Contains('dryRun')) {
    $wc = [regex]::Replace($wc, '(await\s+saveDB\(env,\s*db\);\s*return\s+json\(\{\s*ok:\s*true[^}]+\}\);)', "if (body?.dryRun) { return json({ ok: true, dryRun: true, added: addedList.length, newItems: addedList.slice(0, 80) }); }`n        `$1")
    $wc = [regex]::Replace($wc, '(let\s+added\s*=\s*0;)', "`$1`n        const addedList = [];")
    $wc = [regex]::Replace($wc, '(added\+\+;)', "added++; addedList.push({ name: item.name, price: item.price, costPrice: item.costPrice || item.price });")
  }
  [System.IO.File]::WriteAllText($wkPath, $wc, $utf8NoBom)
}

$idxPath = Join-Path (Get-Location) "index.html"
$ic = [System.IO.File]::ReadAllText($idxPath, $utf8NoBom)
$ic = $ic.Replace('if (pv) pv.textContent = formatUSD(curPrice());', 'if (pv) pv.textContent = formatPrice(curPrice()); if (typeof syncProdDlvUI === "function") syncProdDlvUI();')
$ic = $ic.Replace('<span class="font-num text-sm font-black text-amber-300">${formatUSD(fp.price)}</span>', '<span class="font-num text-sm font-black text-amber-300">${formatPrice(fp.price)}</span>')
$ic = $ic.Replace('<span class="font-num text-[10px] line-through text-sky-200">${formatUSD(fp.oldPrice)}</span>', '<span class="font-num text-[10px] line-through text-sky-200">${formatPrice(fp.oldPrice)}</span>')
$ic = $ic.Replace('const pool = (state.data.products || []).filter(p => p.status !== ''\u0646\u0641\u062f'' && (devType === ''laptop'' ? isLaptopProd(p) : isPhoneProd(p)));', 'const pool = (state.data.products || []).filter(p => p.status !== ''\u0646\u0641\u062f'' && p.category !== ''\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a'' && (devType === ''laptop'' ? !isPhoneProd(p) : !isLaptopProd(p)));')
$ic = $ic.Replace('.filter(x => !activeUses.size || x.score > 1)', '.filter(x => x.score >= 1)')
$ic = $ic.Replace('<div class="rounded-2xl p-3.5 bg-gradient-to-l from-indigo-700 via-blue-700 to-sky-600 text-white shadow-md flex items-center justify-between gap-3">', '${(state.data.settings?.ui?.showDeviceAdvisor !== false) ? `<div class="rounded-2xl p-3.5 bg-gradient-to-l from-indigo-700 via-blue-700 to-sky-600 text-white shadow-md flex items-center justify-between gap-3">')
$ic = $ic.Replace('</button>' + "`r`n" + '          </div>' + "`r`n" + '          ${(state.data.settings?.ui?.showRechargeStrip', '</button></div>` : ''''}' + "`r`n" + '          ${(state.data.settings?.ui?.showRechargeStrip')
$ic = $ic.Replace('</button>' + "`n" + '          </div>' + "`n" + '          ${(state.data.settings?.ui?.showRechargeStrip', '</button></div>` : ''''}' + "`n" + '          ${(state.data.settings?.ui?.showRechargeStrip')
[System.IO.File]::WriteAllText($idxPath, $ic, $utf8NoBom)

$admPath = Join-Path (Get-Location) "admin.html"
$ac = [System.IO.File]::ReadAllText($admPath, $utf8NoBom)
$ac = $ac.Replace('id="bulkMarkupVal" type="number" step="0.5" min="0"', 'id="bulkMarkupVal" type="number" step="0.5" min="-90"')
$ac = $ac.Replace('if (!val || val <= 0)', 'if (!Number.isFinite(val))')
$ac = $ac.Replace('if (isNaN(val) || val <= 0)', 'if (!Number.isFinite(val))')

if ($ac.Contains('id="syncTheTechFreaksBtn"') -and -not $ac.Contains('id="checkSupplierNewBtn"')) {
  $ac = $ac.Replace('id="syncTheTechFreaksBtn"', 'id="checkSupplierNewBtn" class="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-sm transition">\u0641\u062d\u0635 \u0627\u0644\u062c\u062f\u064a\u062f</button><div id="supplierNewPreviewBox" class="hidden mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-2"></div><button type="button" id="syncTheTechFreaksBtn"')
}

if (-not $ac.Contains('dryRun: true')) {
  $syncBindAnchor = "document.getElementById('syncTheTechFreaksBtn')?.addEventListener('click'"
  if ($ac.Contains($syncBindAnchor)) {
    $checkHandler = "document.getElementById('checkSupplierNewBtn')?.addEventListener('click', async () => {`n" +
    "        const box = document.getElementById('supplierNewPreviewBox');`n" +
    "        const btn = document.getElementById('checkSupplierNewBtn');`n" +
    "        if (btn) { btn.disabled = true; btn.textContent = '...'; }`n" +
    "        try {`n" +
    "          const res = await adminApi('/api/admin/products/sync-thetechfreaks', { method: 'POST', body: JSON.stringify({ dryRun: true }) });`n" +
    "          const items = res.newItems || [];`n" +
    "          if (box) {`n" +
    "            box.classList.remove('hidden');`n" +
    "            box.innerHTML = items.length ? ('<div class=`"font-black text-amber-900`">\u064a\u0648\u062c\u062f ' + items.length + ' \u0645\u0646\u062a\u062c \u062c\u062f\u064a\u062f \u063a\u064a\u0631 \u0645\u0636\u0627\u0641:</div><div class=`"max-h-40 overflow-y-auto space-y-1`">' + items.map(it => '<div class=`"flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-amber-200`"><span class=`"font-bold truncate`">' + escapeHtml(it.name) + ' <span class=`"px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black`">\u062c\u062f\u064a\u062f</span></span><span class=`"font-num font-black text-blue-700`">$' + it.price + '</span></div>').join('') + '</div>') : '<div class=`"font-bold text-emerald-700`">\u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0634\u0631\u0643\u0629 \u0645\u062d\u062f\u0651\u062b\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</div>';`n" +
    "          }`n" +
    "        } catch (err) { showToast(err.message, 'error'); }`n" +
    "        if (btn) { btn.disabled = false; btn.textContent = '\u0641\u062d\u0635 \u0627\u0644\u062c\u062f\u064a\u062f'; }`n" +
    "      });`n      " + $syncBindAnchor
    $ac = $ac.Replace($syncBindAnchor, $checkHandler)
  }
}
[System.IO.File]::WriteAllText($admPath, $ac, $utf8NoBom)

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68|69|70|71)', 'v72'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68|69|70|71)'", "APP_VERSION = '72'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68|69|70|71)"?', '"v": "72"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68|69|70|71)"?', '"version": "72"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v72: supplier new-items preview + basePrice markup reset + customer price fix + inclusive advisor"
git push origin main
if (Get-Command wrangler -ErrorAction SilentlyContinue) { wrangler deploy } elseif (Get-Command npx -ErrorAction SilentlyContinue) { npx wrangler deploy }
Write-Host "V72 PUSHED & DEPLOYED SUCCESSFULLY!" -ForegroundColor Green
