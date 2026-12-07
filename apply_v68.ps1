$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$adminPath = Join-Path (Get-Location) "admin.html"
$c = [System.IO.File]::ReadAllText($adminPath, $utf8NoBom)

# 1. Remove reload loop & add permanent guard
$oldChk = "if (j && j.v && String(j.v) !== APP_VERSION) {"
$newChk = "if (j && j.v && Number(j.v) > Number(APP_VERSION) && sessionStorage.getItem('rinawi_reloaded_v') !== String(j.v)) { sessionStorage.setItem('rinawi_reloaded_v', String(j.v));"
if ($c.Contains($oldChk)) { $c = $c.Replace($oldChk, $newChk) }

# 2. Apply Global Minimalist SaaS Theme to <style>
$styleAnchor = "@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }"
$globalCss = @"
@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
    body { background-color: #f8fafc !important; }
    .brand-sidebar { background: #ffffff !important; border-left: 1px solid #e2e8f0 !important; box-shadow: none !important; }
    .brand-hero {
      background:
        radial-gradient(circle at 12% 20%, rgba(56, 189, 248, 0.18), transparent 48%),
        linear-gradient(135deg, #0f172a 0%, #1e293b 65%, #0f172a 100%) !important;
      border: 1px solid #1e293b;
      box-shadow: 0 10px 28px -12px rgba(15, 23, 42, 0.35) !important;
    }
    .saas-card {
      background: #ffffff !important;
      border: 1px solid #e2e8f0 !important;
      border-radius: 1rem !important;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04) !important;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .saas-card:hover { border-color: #cbd5e1 !important; }
    main table { border-collapse: separate; border-spacing: 0; }
    main table thead th { background-color: #f8fafc; color: #64748b; font-weight: 700; border-bottom: 1px solid #e2e8f0; }
    main table tbody tr { transition: background-color 0.12s ease; }
    main table tbody tr:hover { background-color: #f8fafc; }
    main input:not([type="checkbox"]):not([type="radio"]):not([type="color"]),
    main select,
    main textarea {
      border-color: #e2e8f0;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    main input:not([type="checkbox"]):not([type="radio"]):not([type="color"]):focus,
    main select:focus,
    main textarea:focus {
      outline: none;
      border-color: #0f172a !important;
      box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.08);
    }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 9999px; }
    ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
"@
if (-not $c.Contains("Global Minimalist SaaS") -and -not $c.Contains("border-left: 1px solid #e2e8f0 !important")) {
    $c = $c.Replace($styleAnchor, $globalCss)
}

# 3. Clean Light-Mode Minimalist Sidebar
$c = $c.Replace('<div class="p-5 flex items-center gap-3 border-b border-white/10">', '<div class="p-5 flex items-center gap-3 border-b border-slate-100">')
$c = $c.Replace('<div class="font-num font-extrabold text-base text-white truncate">Rinawi Tech</div>', '<div class="font-num font-black text-base text-slate-900 truncate">Rinawi Tech</div>')
$c = $c.Replace('text-sky-300 font-semibold', 'text-slate-500 font-semibold')
$c = $c.Replace('px-3 mb-2 text-[11px] font-bold text-sky-300/70', 'px-3 mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400')
$c = $c.Replace("bg-white text-blue-900 shadow-md' : 'text-slate-200 hover:bg-white/10'", "bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'")
$c = $c.Replace("text-blue-600' : 'text-sky-300'", "text-sky-400' : 'text-slate-400'")
$c = $c.Replace("bg-blue-100 text-blue-800' : 'bg-white/15 text-sky-200'", "bg-white/15 text-white' : 'bg-slate-100 text-slate-600'")
$c = $c.Replace('<div class="p-4 border-t border-white/10 space-y-2">', '<div class="p-4 border-t border-slate-100 space-y-2">')
$c = $c.Replace('bg-white/10 hover:bg-white/15 text-sky-100', 'bg-slate-100 hover:bg-slate-200 text-slate-700')
$c = $c.Replace('bg-rose-500/20 hover:bg-rose-500/30 text-rose-200', 'bg-rose-50 hover:bg-rose-100 text-rose-700')

[System.IO.File]::WriteAllText($adminPath, $c, $utf8NoBom)

# 4. Also harden index.html reload guard + bump all files to v68
$indexPath = Join-Path (Get-Location) "index.html"
if (Test-Path $indexPath) {
    $ic = [System.IO.File]::ReadAllText($indexPath, $utf8NoBom)
    if ($ic.Contains($oldChk)) {
        $ic = $ic.Replace($oldChk, $newChk)
        [System.IO.File]::WriteAllText($indexPath, $ic, $utf8NoBom)
    }
}

$files = @("admin.html", "index.html", "v30_admin.js", "v30_customer.js", "v36_debts.js", "sw.js", "version.json")
foreach ($f in $files) {
    if (Test-Path $f) {
        $txt = [System.IO.File]::ReadAllText((Join-Path (Get-Location) $f), $utf8NoBom)
        $txt = $txt -replace 'v(66|67)', 'v68'
        $txt = $txt -replace "APP_VERSION\s*=\s*'(66|67)'", "APP_VERSION = '68'"
        $txt = $txt -replace '"v"\s*:\s*"?(66|67)"?', '"v": "68"'
        $txt = $txt -replace '"version"\s*:\s*"?(66|67)"?', '"version": "68"'
        [System.IO.File]::WriteAllText((Join-Path (Get-Location) $f), $txt, $utf8NoBom)
    }
}

git add -A
git commit -m "v68: stop auto-reload loop + apply global minimalist SaaS theme to entire admin"
git push origin main
Write-Host "V68 PUSHED SUCCESSFULLY!" -ForegroundColor Green
