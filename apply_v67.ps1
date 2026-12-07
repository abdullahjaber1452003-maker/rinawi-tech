$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$adminPath = Join-Path (Get-Location) "admin.html"
$c = [System.IO.File]::ReadAllText($adminPath, $utf8NoBom)

$pat = '(?m)\r?\n\s*<button type="button" data-del-p="\$\{p\.id\}" class="del-p-btn px-2\.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-\[11px\] font-bold">\u062d\u0630\u0641</button>\s*\r?\n\s*</div>\s*\r?\n\s*</div>\s*\r?\n\s*`\)\.join\(''''\)\}\s*\r?\n\s*</div>'
$c2 = [regex]::Replace($c, $pat, '', 1)

if ($c2 -eq $c) {
    throw "Leftover block not found in admin.html!"
}

[System.IO.File]::WriteAllText($adminPath, $c2, $utf8NoBom)

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
    if (Test-Path $f) {
        $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
        $txt = $txt -replace 'v66', 'v67'
        $txt = $txt -replace "APP_VERSION\s*=\s*'66'", "APP_VERSION = '67'"
        $txt = $txt -replace '"version"\s*:\s*"?66"?', '"version": "67"'
        [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
    }
}

git add -A
git commit -m "v67: fix admin.html syntax error and restore clean SaaS products layout"
git push origin main
Write-Host "V67 PUSHED SUCCESSFULLY!" -ForegroundColor Green
