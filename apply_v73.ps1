$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$wkPath = Join-Path (Get-Location) "worker.js"
$wc = [System.IO.File]::ReadAllText($wkPath, $utf8NoBom)

$wc = [regex]::Replace($wc, 'if\s*\(\s*!?\s*Number\.isFinite\(val\)\s*\|\|\s*val\s*===?\s*0\s*\)', 'if (!Number.isFinite(val))')
$wc = [regex]::Replace($wc, 'if\s*\(\s*val\s*<=?\s*0\s*\)', 'if (!Number.isFinite(val))')

$loopPat = 'const cur = Number\(p\.price\) \|\| 0;\s*if \(cur <= 0\) return;\s*if \(!\(Number\(p\.costPrice\) > 0\) && target === ''__IMPORTED__''\) p\.costPrice = cur;\s*const nextP = mode === ''fixed'' \? \(cur \+ val\) : \(cur \* \(1 \+ val / 100\)\);\s*p\.price = Math\.max\(0\.01, Number\(nextP\.toFixed\(2\)\)\);'
$loopRep = "const cur = Number(p.price) || 0;`n        if (cur <= 0) return;`n        if (!(Number(p.costPrice) > 0) && target === '__IMPORTED__') p.costPrice = cur;`n        if (!(Number(p.basePrice) > 0)) p.basePrice = (target === '__IMPORTED__' && Number(p.costPrice) > 0) ? Number(p.costPrice) : cur;`n        const base = Number(p.basePrice) || cur;`n        const nextP = mode === 'fixed' ? (base + val) : (base * (1 + val / 100));`n        p.price = Math.max(0.01, Number(nextP.toFixed(2)));"
$wc = [regex]::Replace($wc, $loopPat, $loopRep)

if (-not $wc.Contains('newItemsDetail')) {
  $wc = $wc.Replace('const newProducts = [];', 'const newProducts = []; const newItemsDetail = [];')
  $wc = $wc.Replace("db.products.unshift({ id: 'PRD-'", "newItemsDetail.push({ name: nm, price: finalPr, costPrice: pr }); if (!body?.dryRun) db.products.unshift({ id: 'PRD-'")
  $wc = $wc.Replace('db.settings.supplierSync = { checkedAt:', 'if (body?.dryRun) return json({ ok: true, dryRun: true, newCount: newItemsDetail.length, outCount: outOfStock.length, newItems: newItemsDetail.slice(0, 100), outOfStock }); db.settings.supplierSync = { checkedAt:')
}

if (-not $wc.Contains('showDeviceAdvisor')) {
  $wc = $wc.Replace('showCashbackBadge: db.settings.ui.showCashbackBadge !== false,', "showCashbackBadge: db.settings.ui.showCashbackBadge !== false,`n        showDeviceAdvisor: db.settings.ui.showDeviceAdvisor !== false,")
  $wc = $wc.Replace('showCashbackBadge: body.ui.showCashbackBadge !== undefined ? Boolean(body.ui.showCashbackBadge) : (cur.showCashbackBadge !== false),', "showCashbackBadge: body.ui.showCashbackBadge !== undefined ? Boolean(body.ui.showCashbackBadge) : (cur.showCashbackBadge !== false),`n        showDeviceAdvisor: body.ui.showDeviceAdvisor !== undefined ? Boolean(body.ui.showDeviceAdvisor) : (cur.showDeviceAdvisor !== false),")
}
[System.IO.File]::WriteAllText($wkPath, $wc, $utf8NoBom)

$admPath = Join-Path (Get-Location) "admin.html"
$ac = [System.IO.File]::ReadAllText($admPath, $utf8NoBom)

$ac = [regex]::Replace($ac, 'if\s*\(\s*!\s*val\s*\|\|\s*val\s*<=?\s*0\s*\)', 'if (!Number.isFinite(val))')
$ac = [regex]::Replace($ac, 'if\s*\(\s*isNaN\(val\)\s*\|\|\s*val\s*===?\s*0\s*\)', 'if (!Number.isFinite(val))')
$ac = [regex]::Replace($ac, 'min="0"([^>]*bulk)', 'min="-90"$1')

if (-not $ac.Contains('uiShowDeviceAdvisor')) {
  $ac = $ac.Replace("['uiShowCashbackBadge',", "['uiShowDeviceAdvisor', '\u0625\u0638\u0647\u0627\u0631 \u0645\u0633\u062a\u0634\u0627\u0631 \u0627\u062e\u062a\u064a\u0627\u0631 \u0627\u0644\u062c\u0647\u0627\u0632 \u0627\u0644\u0630\u0643\u064a \u0644\u0644\u0632\u0628\u0627\u0626\u0646', ui.showDeviceAdvisor !== false],`n                    ['uiShowCashbackBadge',")
  $ac = $ac.Replace("showCashbackBadge: Boolean(document.getElementById('uiShowCashbackBadge')?.checked),", "showCashbackBadge: Boolean(document.getElementById('uiShowCashbackBadge')?.checked),`n          showDeviceAdvisor: Boolean(document.getElementById('uiShowDeviceAdvisor')?.checked),")
}

if (-not $ac.Contains('id="checkSupplierNewBtn"')) {
  $ac = [regex]::Replace($ac, '(<button[^>]*id="sync[^"]*"[^>]*>)', '<button type="button" id="checkSupplierNewBtn" class="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-sm transition">\u0641\u062d\u0635 \u0627\u0644\u062c\u062f\u064a\u062f</button><div id="supplierNewPreviewBox" class="hidden mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-2"></div>$1', 1)
}
if (-not $ac.Contains('dryRun: true')) {
  $ac = [regex]::Replace($ac, "(document\.getElementById\('sync[^']+'\)\?\.addEventListener\('click')", "document.getElementById('checkSupplierNewBtn')?.addEventListener('click', async () => {`n        const box = document.getElementById('supplierNewPreviewBox');`n        const btn = document.getElementById('checkSupplierNewBtn');`n        if (btn) { btn.disabled = true; btn.textContent = '...'; }`n        try {`n          const res = await adminApi('/api/admin/products/sync-thetechfreaks', 'POST', { dryRun: true });`n          const items = res.newItems || [];`n          if (box) {`n            box.classList.remove('hidden');`n            box.innerHTML = items.length ? ('<div class=`"font-black text-amber-900`">\u064a\u0648\u062c\u062f ' + items.length + ' \u0645\u0646\u062a\u062c \u062c\u062f\u064a\u062f \u063a\u064a\u0631 \u0645\u0636\u0627\u0641:</div><div class=`"max-h-40 overflow-y-auto space-y-1`">' + items.map(it => '<div class=`"flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-amber-200`"><span class=`"font-bold truncate`">' + escapeHtml(it.name) + ' <span class=`"px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black`">\u062c\u062f\u064a\u062f</span></span><span class=`"font-num font-black text-blue-700`">$' + it.price + '</span></div>').join('') + '</div>') : '<div class=`"font-bold text-emerald-700`">\u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0634\u0631\u0643\u0629 \u0645\u062d\u062f\u0651\u062b\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</div>';`n          }`n        } catch (err) { showToast(err.message, 'error'); }`n        if (btn) { btn.disabled = false; btn.textContent = '\u0641\u062d\u0635 \u0627\u0644\u062c\u062f\u064a\u062f'; }`n      });`n      `$1", 1)
}
[System.IO.File]::WriteAllText($admPath, $ac, $utf8NoBom)

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68|69|70|71|72)', 'v73'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68|69|70|71|72)'", "APP_VERSION = '73'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68|69|70|71|72)"?', '"v": "73"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68|69|70|71|72)"?', '"version": "73"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v73: supplier new check + basePrice markup reset + advisor control"
git push origin main
if (Get-Command wrangler -ErrorAction SilentlyContinue) { wrangler deploy } elseif (Get-Command npx -ErrorAction SilentlyContinue) { npx wrangler deploy }
Write-Host "V73 PUSHED & DEPLOYED SUCCESSFULLY!" -ForegroundColor Green
