$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$idxPath = Join-Path (Get-Location) "index.html"
$ic = [System.IO.File]::ReadAllText($idxPath, $utf8NoBom)

# 1. Fix doubled single quotes from earlier here-string
$ic = $ic.Replace("''bg-slate-900 text-white border-slate-900''", "'bg-slate-900 text-white border-slate-900'")
$ic = $ic.Replace("''bg-white text-slate-700 border-slate-200''", "'bg-white text-slate-700 border-slate-200'")
$ic = $ic.Replace(".join('''')", ".join('')")
$ic = $ic.Replace("`n''})", "`n'')}")

# 2. Remove orphaned closing braces left after runProdGps
$ic = [regex]::Replace($ic, "(addEventListener\('click', runProdGps\);)\s*syncProdDlvUI\(\);\s*\}\);\s*\}\);", '$1')

if ($ic.Contains("''bg-") -or $ic.Contains(".join('''')")) {
  throw "Still found broken quotes in index.html!"
}

[System.IO.File]::WriteAllText($idxPath, $ic, $utf8NoBom)

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
    $txt = $txt -replace 'v(66|67|68|69|70)', 'v71'
    $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67|68|69|70)'", "APP_VERSION = '71'"
    $txt = $txt -replace '"v"\s*:\s*"?(66|67|68|69|70)"?', '"v": "71"'
    $txt = $txt -replace '"version"\s*:\s*"?(66|67|68|69|70)"?', '"version": "71"'
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
  }
}

git add -A
git commit -m "v71: fix syntax errors in index.html delivery UI"
git push origin main
Write-Host "V71 PUSHED SUCCESSFULLY!" -ForegroundColor Green
