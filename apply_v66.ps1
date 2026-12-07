$utf8 = New-Object System.Text.UTF8Encoding($false)

# Restore working v64 admin.html first
git checkout HEAD~1 -- admin.html

$adm = [System.IO.File]::ReadAllText("$PWD\admin.html", $utf8)
$adm = $adm -replace "APP_VERSION\s*=\s*'64'", "APP_VERSION = '66'" `
            -replace "'v64'", "'v66'" `
            -replace '>v64<', '>v66<' `
            -replace '\?v=64', '?v=66'

# 1. Clean horizontal pill-tabs layout for renderProductsTab
$rptPat = '(?s)function renderProductsTab\(db, loyalty\) \{.*?\n    \}\s*\n\s*function renderProductsTabInner'
$rptRep = @'
function renderProductsTab(db, loyalty) {
      const allProds = db.products || [];
      const ushareProds = allProds.filter(p => /ushare|\u064a\u0648\u0634\u064a\u0631/i.test(p.name + ' ' + (p.specs || '')));
      const alfaProds = allProds.filter(p => /alfa|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627/i.test(p.name + ' ' + (p.specs || '')) && !/ushare|\u064a\u0648\u0634\u064a\u0631/i.test(p.name + ' ' + (p.specs || '')));
      const touchProds = allProds.filter(p => /touch|\u062a\u0627\u062a\u0634|mtc/i.test(p.name + ' ' + (p.specs || '')));
      const otherProds = allProds.filter(p => !/ushare|\u064a\u0648\u0634\u064a\u0631|alfa|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627|touch|\u062a\u0627\u062a\u0634|mtc/i.test(p.name + ' ' + (p.specs || '')) && p.category !== '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a');
      const subs = db.subscriptions || [];
      const sec = state.prodSection || 'other';
      const subSec = state.prodSubSec || 'all';

      const tabs = [
        { id: 'other', title: '\u0645\u0646\u062a\u062c\u0627\u062a \u0627\u0644\u0645\u062a\u062c\u0631', cnt: otherProds.length, dot: 'bg-slate-900', act: 'bg-slate-900 text-white border-slate-900 shadow-sm' },
        { id: 'alfa',  title: '\u0623\u0644\u0641\u0627 (Alfa)', cnt: alfaProds.length, dot: 'bg-rose-600', act: 'bg-rose-600 text-white border-rose-600 shadow-sm' },
        { id: 'touch', title: '\u062a\u0627\u062a\u0634 (Touch)', cnt: touchProds.length, dot: 'bg-blue-600', act: 'bg-blue-600 text-white border-blue-600 shadow-sm' },
        { id: 'ushare',title: '\u064a\u0648\u0634\u064a\u0631 (Ushare)', cnt: ushareProds.length, dot: 'bg-cyan-600', act: 'bg-cyan-700 text-white border-cyan-700 shadow-sm' },
        { id: 'subs',  title: '\u0627\u0634\u062a\u0631\u0627\u0643\u0627\u062a 1323', cnt: subs.length, dot: 'bg-emerald-600', act: 'bg-emerald-600 text-white border-emerald-600 shadow-sm' }
      ];

      let baseProds = sec === 'alfa' ? alfaProds : sec === 'touch' ? touchProds : sec === 'ushare' ? ushareProds : sec === 'other' ? otherProds : [];
      const subList = sec === 'alfa' ? ADMIN_ALFA_SUBS : sec === 'touch' ? ADMIN_TOUCH_SUBS : [];
      const filteredProds = (subList.length && subSec !== 'all') ? baseProds.filter(p => getAdminNetSub(p, sec) === subSec) : baseProds;
      const showInner = (sec === 'alfa' || sec === 'touch' || sec === 'ushare' || sec === 'other' || sec === 'add');

      const importBarHtml = sec === 'subs'
        ? renderTouchImportBar(db)
        : sec === 'alfa'
          ? `<div class="mb-3 px-4 py-2.5 rounded-2xl bg-white border border-rose-200 flex flex-wrap items-center justify-between gap-2 shadow-sm"><span class="text-xs font-extrabold text-rose-900">\u0645\u0632\u0627\u0645\u0646\u0629 \u0628\u0627\u0642\u0627\u062a Alfa \u0648\u0623\u0643\u0648\u0627\u062f 1050</span><button type="button" id="importAlfaExtraBtn" class="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black">\u26a1 \u0627\u0633\u062a\u064a\u0631\u0627\u062f \u0628\u0627\u0642\u0627\u062a Alfa</button></div>`
          : sec === 'touch'
            ? `<div class="mb-3 px-4 py-2.5 rounded-2xl bg-white border border-sky-200 flex flex-wrap items-center justify-between gap-2 shadow-sm"><span class="text-xs font-extrabold text-blue-900">\u0645\u0632\u0627\u0645\u0646\u0629 \u0628\u0627\u0642\u0627\u062a Touch \u0627\u0644\u0631\u0633\u0645\u064a\u0629 \u0648\u0623\u0643\u0648\u0627\u062f 1188</span><button type="button" id="importTouchBtn" class="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black">\u26a1 \u0627\u0633\u062a\u064a\u0631\u0627\u062f \u0628\u0627\u0642\u0627\u062a Touch</button></div>`
            : sec === 'ushare'
              ? `<div class="mb-3 px-4 py-2.5 rounded-2xl bg-white border border-cyan-200 flex flex-wrap items-center justify-between gap-2 shadow-sm"><span class="text-xs font-extrabold text-cyan-900">\u0645\u0632\u0627\u0645\u0646\u0629 \u0628\u0627\u0642\u0627\u062a Ushare \u0627\u0644\u0640 7</span><button type="button" id="importUshareBtn" class="px-3.5 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-black">\u26a1 \u0627\u0633\u062a\u064a\u0631\u0627\u062f Ushare</button></div>`
              : '';

      const subPillsHtml = subList.length ? `
        <div class="flex flex-wrap gap-1.5 mb-3">
          ${subList.map(sg => {
            const cnt = sg.id === 'all' ? baseProds.length : baseProds.filter(p => getAdminNetSub(p, sec) === sg.id).length;
            const act = subSec === sg.id;
            return `<button type="button" data-prod-sub="${sg.id}" class="prod-sub-btn px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${act ? (sec === 'alfa' ? 'bg-rose-600 text-white border-rose-600' : 'bg-blue-700 text-white border-blue-700') : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'}">${sg.label} <span class="font-num opacity-75">(${cnt})</span></button>`;
          }).join('')}
        </div>
      ` : '';

      return `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 mb-4 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            ${tabs.map(t => {
              const isA = sec === t.id;
              return `<button type="button" data-prod-sec="${t.id}" class="prod-sec-btn px-3.5 py-2 rounded-xl border text-xs font-black transition flex items-center gap-2 ${isA ? t.act : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300'}"><span class="w-2 h-2 rounded-full ${isA ? 'bg-white' : t.dot}"></span><span>${t.title}</span><span class="font-num text-[11px] opacity-80">(${t.cnt})</span></button>`;
            }).join('')}
          </div>
          <div class="flex items-center gap-2">
            ${sec !== 'add' && sec !== 'subs' ? `<button type="button" data-quick-add="${sec}" class="quick-add-sec-btn px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black shadow-sm">+ \u0625\u0636\u0627\u0641\u0629 \u0647\u0646\u0627</button>` : `<button type="button" data-prod-sec="other" class="prod-sec-btn px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">\u2190 \u0639\u0648\u062f\u0629</button>`}
          </div>
        </div>
        ${sec === 'other' ? `<div class="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-2.5 mb-3 flex flex-wrap items-center justify-between gap-2"><div class="text-xs flex items-center gap-2"><span class="font-black text-slate-800">\ud83d\udd14 \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0648\u0631\u062f\u064a\u0646 (thetechfreaks.store)</span><span id="supSyncStatusTxt" class="text-[11px] text-slate-500">${db.settings?.supplierSync?.checkedAt ? ('\u0622\u062e\u0631 \u0641\u062d\u0635: ' + String(db.settings.supplierSync.checkedAt).slice(0,16).replace('T',' ') + ' \u2022 \u0646\u0641\u062f: ' + (db.settings.supplierSync.outCount||0) + ' \u2022 \u062c\u062f\u064a\u062f: ' + (db.settings.supplierSync.newCount||0)) : ''}</span></div><button type="button" id="checkSupplierSyncBtn" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black">\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0622\u0646</button></div>` : ''}
        ${importBarHtml}
        ${subPillsHtml}
        <div class="${showInner ? '' : 'hidden'}">
          ${renderProductsTabInner({ ...db, products: filteredProds }, loyalty, sec)}
        </div>
      `;
    }

    function renderProductsTabInner
'@.Trim()
$adm = [regex]::Replace($adm, $rptPat, $rptRep)

# 2. Compact side-by-side Cashback + Price Markup cards
$inGridPat = '(?s)<div class="\$\{sec === ''add'' \? ''hidden '' : ''''\}space-y-3">.*?</div>\s*\n\s*\$\{sec === ''add'''
$inGridRep = @'
<div class="${sec === 'add' ? 'hidden ' : ''}grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-col justify-between gap-2">
              <div class="text-xs font-black text-slate-800">\ud83d\udcb0 \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u0643\u0627\u0634 \u0628\u0627\u0643 \u0644\u0647\u0630\u0627 \u0627\u0644\u0642\u0633\u0645</div>
              <form id="bulkCashbackForm" class="flex flex-wrap items-center gap-1.5">
                <select id="bulkCat" class="flex-1 min-w-[120px] px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">
                  ${sec === 'alfa' ? `
                    <option value="__ALFA__">\u0623\u0644\u0641\u0627 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                    <option value="__ALFA_GIFT__">\u0623\u0644\u0641\u0627 \u062c\u064a\u0641\u062a</option>
                    <option value="__ALFA_BOOSTER__">\u0623\u0644\u0641\u0627 \u0628\u0648\u0633\u062a\u0631</option>
                    <option value="__ALFA_RECHARGE__">\u062a\u0634\u0631\u064a\u062c \u0623\u0644\u0641\u0627</option>
                  ` : sec === 'touch' ? `
                    <option value="__TOUCH__">\u062a\u0627\u062a\u0634 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                    <option value="__TOUCH_MAGIC__">\u062a\u0627\u062a\u0634 Magic</option>
                    <option value="__TOUCH_RECHARGE__">\u062a\u0634\u0631\u064a\u062c \u062a\u0627\u062a\u0634</option>
                  ` : sec === 'ushare' ? `
                    <option value="__USHARE__">\u064a\u0648\u0634\u064a\u0631 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                  ` : `
                    <option value="__STORE_ONLY__" ${state.prodCatFilter === '\u0627\u0644\u0643\u0644' ? 'selected' : ''}>\u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631</option>
                    ${getStoreCats().filter(c => c !== '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a').map(c => `<option value="${escapeHtml(c)}" ${state.prodCatFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                  `}
                </select>
                <select id="bulkMode" class="px-2 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
                  <option value="percent">%</option>
                  <option value="fixed">$</option>
                </select>
                <input id="bulkPct" type="text" inputmode="decimal" value="${state.lastBulkVal !== undefined ? state.lastBulkVal : loyalty.cashbackPercent}" class="w-16 px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-num font-bold text-center" />
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black">\u062a\u0637\u0628\u064a\u0642</button>
              </form>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-col justify-between gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-black text-slate-800">\ud83d\udcb9 \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0628\u0627\u0644\u062c\u0645\u0644\u0629</span>
                <label class="flex items-center gap-1 text-[10px] font-bold text-slate-500 cursor-pointer"><input id="bulkSaveSupRule" type="checkbox" checked class="rounded" /> \u062a\u0644\u0642\u0627\u0626\u064a \u0644\u0644\u0645\u0633\u062a\u0648\u0631\u062f</label>
              </div>
              <form id="bulkPriceForm" class="flex flex-wrap items-center gap-1.5">
                <select id="bulkPriceTarget" class="flex-1 min-w-[120px] px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">
                  ${sec === 'alfa' ? `
                    <option value="__ALFA__">\u0623\u0644\u0641\u0627 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                    <option value="__ALFA_GIFT__">\u0623\u0644\u0641\u0627 \u062c\u064a\u0641\u062a</option>
                    <option value="__ALFA_BOOSTER__">\u0623\u0644\u0641\u0627 \u0628\u0648\u0633\u062a\u0631</option>
                    <option value="__ALFA_RECHARGE__">\u062a\u0634\u0631\u064a\u062c \u0623\u0644\u0641\u0627</option>
                  ` : sec === 'touch' ? `
                    <option value="__TOUCH__">\u062a\u0627\u062a\u0634 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                    <option value="__TOUCH_MAGIC__">\u062a\u0627\u062a\u0634 Magic</option>
                    <option value="__TOUCH_RECHARGE__">\u062a\u0634\u0631\u064a\u062c \u062a\u0627\u062a\u0634</option>
                  ` : sec === 'ushare' ? `
                    <option value="__USHARE__">\u064a\u0648\u0634\u064a\u0631 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</option>
                  ` : `
                    <option value="__IMPORTED__">\u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0633\u062a\u0648\u0631\u062f\u0629 (thetechfreaks)</option>
                    <option value="__STORE_ONLY__">\u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631</option>
                    ${getStoreCats().filter(c => c !== '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a').map(c => `<option value="${escapeHtml(c)}" ${state.prodCatFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                  `}
                </select>
                <select id="bulkPriceMode" class="px-2 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
                  <option value="percent">+%</option>
                  <option value="fixed">+$</option>
                </select>
                <input id="bulkPriceVal" type="text" inputmode="decimal" placeholder="10" class="w-16 px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-num font-bold text-center" />
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black">\u062a\u0637\u0628\u064a\u0642</button>
              </form>
            </div>
          </div>

          ${sec === 'add'
'@.Trim()
$adm = [regex]::Replace($adm, $inGridPat, $inGridRep)

# 3. Clean 3-column compact SaaS product cards grid (matching exact .join('') end anchor!)
$cardsPat = '(?s)<div class="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-\[680px\] overflow-y-auto">.*?`\)\.join\(''''\)\}\s*\n\s*</div>'
$cardsRep = @'
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[680px] overflow-y-auto">
                ${items.map(p => `
                  <div class="p-3.5 rounded-2xl bg-white border ${p.featured ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'} hover:border-blue-300 transition flex flex-col justify-between gap-2.5 shadow-sm">
                    <div class="flex items-start gap-2.5">
                      <img src="${escapeHtml(p.image || FALLBACK_PROD_IMG)}" onerror="this.onerror=null;this.src=FALLBACK_PROD_IMG" class="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0 bg-slate-50" />
                      <div class="min-w-0 flex-1">
                        <div class="text-xs font-black text-slate-900 line-clamp-2 leading-snug">${p.featured ? '\u2b50 ' : ''}${escapeHtml(p.name)}</div>
                        <div class="text-[10px] text-slate-400 font-bold mt-0.5 truncate">${escapeHtml(p.category)}${p.subCategory ? ' \u2022 ' + escapeHtml(p.subCategory) : ''}</div>
                      </div>
                    </div>
                    <div class="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <span class="font-num text-sm font-black text-slate-950">${formatUSD(p.price)}</span>
                      <div class="flex items-center gap-1.5 text-[10px] font-bold">
                        <span class="px-1.5 py-0.5 rounded bg-sky-50 text-blue-700 font-num">${formatUSD(p.cashback)}</span>
                        ${Number(p.costPrice) > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-num">\u0631\u0628\u062d ${formatUSD(Number(p.price) - Number(p.costPrice))}</span>` : ''}
                      </div>
                    </div>
                    <div class="flex items-center justify-between gap-1">
                      <div class="flex items-center gap-1">
                        ${['\u0645\u062a\u0648\u0641\u0631', '\u0646\u0641\u062f'].map(st => `<button type="button" data-pid="${p.id}" data-st="${st}" class="st-btn px-2 py-1 rounded-lg text-[10px] font-bold ${p.status === st ? (st === '\u0645\u062a\u0648\u0641\u0631' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'bg-slate-100 text-slate-600'}">${st}</button>`).join('')}
                      </div>
                      <div class="flex items-center gap-1">
                        <button type="button" data-quick-sell="${p.id}" class="quick-sell-btn px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold">\u0628\u064a\u0639</button>
                        <button type="button" data-edit-full="${p.id}" class="edit-full-btn px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-[10px] font-bold">\u270e</button>
                        <button type="button" data-del-p="${p.id}" class="del-p-btn px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold">\u2715</button>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
'@.Trim()
$adm = [regex]::Replace($adm, $cardsPat, $cardsRep)

[System.IO.File]::WriteAllText("$PWD\admin.html", $adm, $utf8)

foreach ($fn in @('index.html', 'v30_admin.js', 'v30_customer.js', 'v36_debts.js', 'sw.js')) {
  $p = "$PWD\$fn"
  if (Test-Path $p) {
    $c = [System.IO.File]::ReadAllText($p, $utf8)
    $c = $c -replace "'v6[45]'", "'v66'" -replace '\?v=6[45]', '?v=66' -replace 'rinawi-pwa-v6[45]', 'rinawi-pwa-v66' -replace "APP_VERSION\s*=\s*'6[45]'", "APP_VERSION = '66'" -replace '>v6[45]<', '>v66<'
    [System.IO.File]::WriteAllText($p, $c, $utf8)
  }
}
[System.IO.File]::WriteAllText("$PWD\version.json", '{"v":"66"}', $utf8)

git add -A
git commit -m "v66: fix white screen + clean minimalist SaaS admin products layout"
git push origin main
Write-Host "V66 PUSHED SUCCESSFULLY!" -ForegroundColor Green