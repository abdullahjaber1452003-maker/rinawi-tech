$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$idxPath = Join-Path (Get-Location) "index.html"
$ic = [System.IO.File]::ReadAllText($idxPath, $utf8NoBom)

# 1. Update default zones to include 0-500m = $1
$oldDefZones = [regex]::Match($ic, 'const defZones = \[[\s\S]*?\];').Value
if ($oldDefZones) {
  $newDefZones = "const defZones = [`n" +
  "        { id: 'walk', label: '\u0642\u0631\u064a\u0628 \u062c\u062f\u0627\u064b (0\u2013500\u0645)', maxKm: 0.5, feeUsd: 1, costUsd: 0.5 },`n" +
  "        { id: 'near', label: '\u0642\u0631\u064a\u0628 (500\u0645\u20135\u0643\u0645)', maxKm: 5, feeUsd: 2, costUsd: 1.5 },`n" +
  "        { id: 'mid', label: '\u0645\u062a\u0648\u0633\u0637 (5\u201315\u0643\u0645)', maxKm: 15, feeUsd: 3, costUsd: 2.5 },`n" +
  "        { id: 'far', label: '\u0628\u0639\u064a\u062f (+15\u0643\u0645)', maxKm: 999, feeUsd: 5, costUsd: 4 }`n" +
  "      ];"
  $ic = $ic.Replace($oldDefZones, $newDefZones)
}

# 2. Auto-trigger GPS when clicking Delivery in Product Modal & show meters/km
$ic = $ic.Replace('grid-cols-3 gap-1.5', 'grid-cols-2 sm:grid-cols-4 gap-1.5')
$oldProdGps = "document.getElementById('prodDlvGpsBtn')?.addEventListener('click', () => {"
$newProdGps = "const runProdGps = () => {`n" +
"        if (!navigator.geolocation || !dCfgM.shopLat || !dCfgM.shopLng) return;`n" +
"        const gb = document.getElementById('prodDlvGpsBtn'); if (gb) gb.textContent = '\u062c\u0627\u0631\u064a \u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629...';`n" +
"        navigator.geolocation.getCurrentPosition(pos => {`n" +
"          const km = haversineKm(dCfgM.shopLat, dCfgM.shopLng, pos.coords.latitude, pos.coords.longitude);`n" +
"          prodDlvState.distanceKm = Number(km.toFixed(2));`n" +
"          const zi = dCfgM.zones.findIndex(z => km <= (Number(z.maxKm) || 999));`n" +
"          prodDlvState.zoneIdx = zi >= 0 ? zi : dCfgM.zones.length - 1;`n" +
"          document.querySelectorAll('.dlv-zone-btn').forEach(x => x.className = 'dlv-zone-btn p-2 rounded-xl border text-center transition ' + (Number(x.dataset.dlvZi) === prodDlvState.zoneIdx ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'));`n" +
"          const distTxt = km < 1 ? (Math.round(km * 1000) + ' \u0645\u062a\u0631') : (km.toFixed(1) + ' \u0643\u0645');`n" +
"          if (gb) gb.textContent = '\u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0645\u0646 \u0627\u0644\u0645\u062d\u0644: ' + distTxt;`n" +
"          showToast('\u0627\u0644\u0645\u0633\u0627\u0641\u0629: ' + distTxt, 'info');`n" +
"          syncProdDlvUI();`n" +
"        }, () => { if (gb) gb.textContent = '\u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0639\u0628\u0631 GPS'; });`n" +
"      };`n" +
"      document.getElementById('prodDlvGpsBtn')?.addEventListener('click', runProdGps);"

if ($ic.Contains($oldProdGps) -and -not $ic.Contains('runProdGps')) {
  $idxStart = $ic.IndexOf($oldProdGps)
  $idxEnd = $ic.IndexOf('syncProdDlvUI();', $idxStart)
  if ($idxEnd -gt $idxStart) {
    $ic = $ic.Substring(0, $idxStart) + $newProdGps + "`n      " + $ic.Substring($idxEnd)
  }
}
$ic = $ic.Replace("document.getElementById('prodDlvZonesBox')?.classList.toggle('hidden', prodDlvState.mode !== 'delivery');", "document.getElementById('prodDlvZonesBox')?.classList.toggle('hidden', prodDlvState.mode !== 'delivery'); if (prodDlvState.mode === 'delivery' && prodDlvState.distanceKm === null && typeof runProdGps === 'function') runProdGps();")

# 3. Auto-trigger GPS when clicking Delivery in Cart Modal
$ic = $ic.Replace('document.getElementById("cartDlvZonesBox")?.classList.toggle("hidden", cartDlvState.mode !== "delivery");', 'document.getElementById("cartDlvZonesBox")?.classList.toggle("hidden", cartDlvState.mode !== "delivery"); if (cartDlvState.mode === "delivery" && cartDlvState.distanceKm === null) document.getElementById("cartDlvGpsBtn")?.click();')

[System.IO.File]::WriteAllText($idxPath, $ic, $utf8NoBom)

# 4. Bump all files to v70 & push
$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68|69)', 'v70'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68|69)'", "APP_VERSION = '70'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68|69)"?', '"v": "70"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68|69)"?', '"version": "70"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v70: auto GPS distance delivery with 500m $1 tier"
git push origin main
Write-Host "V70 PUSHED SUCCESSFULLY!" -ForegroundColor Green
