$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# ===== 1. worker.js: force-allow 0 & negative in bulk-price-markup =====
$wkPath = Join-Path (Get-Location) "worker.js"
$wc = [System.IO.File]::ReadAllText($wkPath, $utf8NoBom)
$mkIdx = $wc.IndexOf("'/api/admin/products/bulk-price-markup'")
if ($mkIdx -gt 0) {
  $feIdx = $wc.IndexOf("db.products.forEach", $mkIdx)
  if ($feIdx -gt $mkIdx) {
    $head = $wc.Substring($mkIdx, $feIdx - $mkIdx)
    $head2 = [regex]::Replace($head, 'if\s*\([^)]*\bval\b[^)]*\)\s*(return\s+json\([^;]+;\s*\}?|\{[^}]+\})', 'if (!Number.isFinite(val)) return json({ error: "Invalid value" }, 400);')
    $wc = $wc.Substring(0, $mkIdx) + $head2 + $wc.Substring($feIdx)
    Write-Host "[OK] worker.js bulk-price-markup validation unlocked" -ForegroundColor Cyan
  }
}
[System.IO.File]::WriteAllText($wkPath, $wc, $utf8NoBom)

# ===== 2. admin.html: force-allow 0 & negative before bulk-price-markup call =====
$admPath = Join-Path (Get-Location) "admin.html"
$ac = [System.IO.File]::ReadAllText($admPath, $utf8NoBom)
$admMkIdx = $ac.IndexOf("'/api/admin/products/bulk-price-markup'")
if ($admMkIdx -gt 1200) {
  $sliceStart = $admMkIdx - 1200
  $slice = $ac.Substring($sliceStart, 1200)
  $slice2 = [regex]::Replace($slice, 'if\s*\((?:!Number\.isFinite\(val\)|!val|isNaN\(val\)|val\s*<=?\s*0|val\s*===?\s*0)[^)]*\)\s*(?:\{[^}]+\}|return[^;]*;)', 'if (!Number.isFinite(val)) return showToast("Enter a valid number", "error");')
  $ac = $ac.Substring(0, $sliceStart) + $slice2 + $ac.Substring($admMkIdx)
  Write-Host "[OK] admin.html bulk-price-markup validation unlocked" -ForegroundColor Cyan
}
$ac = [regex]::Replace($ac, 'min="0(\.\d+)?"([^>]*id="[^"]*bulk)', 'min="-90"$2')
[System.IO.File]::WriteAllText($admPath, $ac, $utf8NoBom)

# ===== 3. index.html: Full Modern Mobile App UI Redesign =====
$idxPath = Join-Path (Get-Location) "index.html"
$ic = [System.IO.File]::ReadAllText($idxPath, $utf8NoBom)

# Sleek compact header
$ic = $ic.Replace('max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2', 'max-w-5xl mx-auto px-3.5 h-14 flex items-center justify-between gap-2')
$ic = $ic.Replace('w-10 h-10 rounded-full border border-sky-200 shadow-sm shrink-0 object-cover', 'w-9 h-9 rounded-xl border border-slate-200 shadow-sm shrink-0 object-cover')

# Modern mobile product cards (design3)
$oldCardBtn = 'quick-order-btn w-full py-2 rounded-full bg-gradient-to-l ${btnGrad} active:scale-[0.98] text-white text-xs font-extrabold shadow-md transition'
$newCardBtn = 'quick-order-btn w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-black shadow-sm transition'
if ($ic.Contains($oldCardBtn)) {
  $ic = $ic.Replace($oldCardBtn, $newCardBtn)
  Write-Host "[OK] index.html modern product buttons applied" -ForegroundColor Cyan
}

$oldCardArt = 'bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-200/90 shadow-sm hover:shadow-md hover:border-blue-300 transition flex flex-col justify-between gap-2.5'
$newCardArt = 'bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-slate-300 transition flex flex-col justify-between gap-2'
if ($ic.Contains($oldCardArt)) {
  $ic = $ic.Replace($oldCardArt, $newCardArt)
  Write-Host "[OK] index.html modern product cards applied" -ForegroundColor Cyan
}

$ic = $ic.Replace('relative rounded-xl bg-sky-50/90 aspect-[4/3] overflow-hidden', 'relative rounded-xl bg-slate-50 border border-slate-100 aspect-[4/3] overflow-hidden')
$ic = $ic.Replace('add-cart-btn absolute top-2 left-2 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700', 'add-cart-btn absolute top-2 left-2 w-8 h-8 rounded-xl bg-slate-900/90 hover:bg-slate-900')
$ic = $ic.Replace('nav-tab-btn flex flex-col items-center justify-center gap-1 text-blue-700 relative', 'nav-tab-btn flex flex-col items-center justify-center gap-1 text-slate-900 font-black relative')

[System.IO.File]::WriteAllText($idxPath, $ic, $utf8NoBom)

# ===== 4. BUMP TO v74 & DEPLOY =====
$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68|69|70|71|72|73)', 'v74'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68|69|70|71|72|73)'", "APP_VERSION = '74'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68|69|70|71|72|73)"?', '"v": "74"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68|69|70|71|72|73)"?', '"version": "74"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v74: unlock 0/negative bulk markup + modern mobile UI cards"
git push origin main
if (Get-Command wrangler -ErrorAction SilentlyContinue) { wrangler deploy } elseif (Get-Command npx -ErrorAction SilentlyContinue) { npx wrangler deploy }
Write-Host "V74 PUSHED & DEPLOYED SUCCESSFULLY!" -ForegroundColor Green
