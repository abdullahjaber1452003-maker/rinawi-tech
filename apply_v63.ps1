$utf8 = New-Object System.Text.UTF8Encoding($false)

# --- 1. Update worker.js ---
$wk = [System.IO.File]::ReadAllText("$PWD\worker.js", $utf8)

$markupRoute = @'
        // Products: Bulk Price Markup (% or fixed $)
        if (request.method === 'POST' && path === '/api/admin/products/bulk-price-markup') {
          const body = await request.json().catch(() => ({}));
          const mode = body.mode === 'fixed' ? 'fixed' : 'percent';
          const val = Number(body.value) || 0;
          const target = String(body.target || '__IMPORTED__');
          if (val === 0) return json({ error: '\u0623\u062f\u062e\u0644 \u0642\u064a\u0645\u0629 \u0635\u062d\u064a\u062d\u0629 \u0644\u0644\u0632\u064a\u0627\u062f\u0629' }, 400);
          const matchTarget = (p) => {
            const isNet = p.category === '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a' || /ushare|\u064a\u0648\u0634\u064a\u0631|alfa|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627|touch|\u062a\u0627\u062a\u0634|mtc/i.test((p.name || '') + ' ' + (p.specs || ''));
            if (target === '__IMPORTED__') return !isNet && /thetechfreaks\.store/i.test(String(p.image || ''));
            if (target === '__STORE_ONLY__') return !isNet;
            return p.category === target;
          };
          let updated = 0;
          db.products.forEach(p => {
            if (matchTarget(p)) {
              const cur = Number(p.price) || 0;
              if (cur <= 0) return;
              if (!(Number(p.costPrice) > 0) && target === '__IMPORTED__') p.costPrice = cur;
              const nextP = mode === 'fixed' ? (cur + val) : (cur * (1 + val / 100));
              p.price = Math.max(0.01, Number(nextP.toFixed(2)));
              updated += 1;
            }
          });
          if (body.saveSupplierRule && target === '__IMPORTED__') {
            db.settings.supplierMarkup = { mode, value: val };
          }
          await saveDB(env, db);
          return json({ ok: true, updated });
        }

        // Products: Sync Telecom Bundles
'@.TrimEnd()

if ($wk -notmatch '/api/admin/products/bulk-price-markup') {
  $wk = $wk.Replace("        // Products: Sync Telecom Bundles", $markupRoute)
}

$wk = $wk.Replace(
  "if (pr > 0) { db.products.unshift({ id: 'PRD-' + Date.now() + '-' + Math.floor(Math.random()*999), name: nm, category: '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', price: pr, oldPrice: 0, costPrice: 0,",
  "if (pr > 0) { const mk = db.settings?.supplierMarkup; const finalPr = (mk && Number(mk.value)) ? Math.max(0.01, Number((mk.mode === 'fixed' ? (pr + Number(mk.value)) : (pr * (1 + Number(mk.value) / 100))).toFixed(2))) : pr; db.products.unshift({ id: 'PRD-' + Date.now() + '-' + Math.floor(Math.random()*999), name: nm, category: '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', price: finalPr, oldPrice: 0, costPrice: pr,"
)
[System.IO.File]::WriteAllText("$PWD\worker.js", $wk, $utf8)

# --- 2. Update admin.html ---
$adm = [System.IO.File]::ReadAllText("$PWD\admin.html", $utf8)
$adm = $adm -replace "APP_VERSION = '62'", "APP_VERSION = '63'" `
            -replace "'v62'", "'v63'" `
            -replace '>v62<', '>v63<' `
            -replace '\?v=62', '?v=63'

# Scope bulkCat options strictly to the currently open section + add bulkPriceForm
$bulkPat = '(?s)<div class="\$\{sec === ''add'' \? ''hidden '' : ''''\}saas-card rounded-2xl p-4.*?</div>\s*\n\s*\$\{sec === ''add'''
$bulkRep = @'
<div class="${sec === 'add' ? 'hidden ' : ''}space-y-3">
            <div class="saas-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-sky-200 bg-sky-50/50">
              <div>
                <h3 class="text-sm font-extrabold text-blue-950 flex items-center gap-1.5"><i data-lucide="percent" class="w-4 h-4 text-blue-600"></i> \u062a\u0639\u062f\u064a\u0644 \u0646\u0633\u0628\u0629 \u0627\u0644\u0643\u0627\u0634 \u0628\u0627\u0643 \u0644\u0647\u0630\u0627 \u0627\u0644\u0642\u0633\u0645 \u0641\u0642\u0637</h3>
                <p class="text-xs text-slate-600">\u064a\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u0645\u0641\u062a\u0648\u062d \u062d\u0627\u0644\u064a\u0627\u064b \u0641\u0642\u0637</p>
              </div>
              <form id="bulkCashbackForm" class="flex flex-wrap items-center gap-2">
                <select id="bulkCat" class="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-900">
                  ${sec === 'alfa' ? `
                    <option value="__ALFA__">\ud83d\udd34 \u0623\u0644\u0641\u0627 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Alfa)</option>
                    <option value="__ALFA_GIFT__">\ud83c\udf81 \u0623\u0644\u0641\u0627 \u062c\u064a\u0641\u062a (\u0627\u0644\u0634\u0647\u0631\u064a)</option>
                    <option value="__ALFA_BOOSTER__">\u26a1 \u0623\u0644\u0641\u0627 \u0628\u0648\u0633\u062a\u0631 + 20 \u062f\u0642\u064a\u0642\u0629</option>
                    <option value="__ALFA_RECHARGE__">\ud83d\udcb3 \u062a\u0634\u0631\u064a\u062c \u0623\u0644\u0641\u0627 \u0641\u0642\u0637</option>
                  ` : sec === 'touch' ? `
                    <option value="__TOUCH__">\ud83d\udd35 \u062a\u0627\u062a\u0634 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Touch)</option>
                    <option value="__TOUCH_MAGIC__">\ud83d\udcf6 \u062a\u0627\u062a\u0634 \u0634\u0647\u0631\u064a Magic</option>
                    <option value="__TOUCH_RECHARGE__">\ud83d\udcb3 \u062a\u0634\u0631\u064a\u062c \u062a\u0627\u062a\u0634 \u0641\u0642\u0637</option>
                  ` : sec === 'ushare' ? `
                    <option value="__USHARE__">\ud83c\udf10 \u064a\u0648\u0634\u064a\u0631 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Ushare)</option>
                  ` : `
                    <option value="__STORE_ONLY__" ${state.prodCatFilter === '\u0627\u0644\u0643\u0644' ? 'selected' : ''}>\ud83d\udcf1 \u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631</option>
                    ${getStoreCats().filter(c => c !== '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a').map(c => `<option value="${escapeHtml(c)}" ${state.prodCatFilter === c ? 'selected' : ''}>\ud83d\udce6 ${escapeHtml(c)}</option>`).join('')}
                  `}
                </select>
                <select id="bulkMode" class="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800">
                  <option value="percent">\u0646\u0633\u0628\u0629 %</option>
                  <option value="fixed">\u0645\u0628\u0644\u063a \u062b\u0627\u0628\u062a $</option>
                </select>
                <input id="bulkPct" type="text" inputmode="decimal" value="${state.lastBulkVal !== undefined ? state.lastBulkVal : loyalty.cashbackPercent}" placeholder="0.5" class="w-20 px-2.5 py-2 rounded-xl bg-white border border-blue-400 text-xs font-num font-bold text-slate-900 text-center" />
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold">\u062a\u0637\u0628\u064a\u0642 \u0627\u0644\u0622\u0646</button>
              </form>
            </div>

            <div class="saas-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-emerald-200 bg-emerald-50/40">
              <div>
                <h3 class="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">\ud83d\udcb9 \u0632\u064a\u0627\u062f\u0629 / \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u062f\u0641\u0639\u0629 \u0648\u0627\u062d\u062f\u0629</h3>
                <p class="text-xs text-slate-600">\u0632\u062f \u0646\u0633\u0628\u0629 (%) \u0623\u0648 \u0645\u0628\u0644\u063a ($) \u0639\u0644\u0649 \u0643\u0644 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0633\u062a\u0648\u0631\u062f\u0629 \u0623\u0648 \u0623\u064a \u0642\u0633\u0645</p>
              </div>
              <form id="bulkPriceForm" class="flex flex-wrap items-center gap-2">
                <select id="bulkPriceTarget" class="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-900">
                  <option value="__IMPORTED__">\ud83d\uded2 \u0643\u0644 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0633\u062a\u0648\u0631\u062f\u0629 (thetechfreaks)</option>
                  <option value="__STORE_ONLY__">\ud83d\udcf1 \u0643\u0644 \u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631</option>
                  ${getStoreCats().map(c => `<option value="${escapeHtml(c)}">\ud83d\udce6 ${escapeHtml(c)}</option>`).join('')}
                </select>
                <select id="bulkPriceMode" class="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800">
                  <option value="percent">\u0632\u064a\u0627\u062f\u0629 %</option>
                  <option value="fixed">\u0632\u064a\u0627\u062f\u0629 $</option>
                </select>
                <input id="bulkPriceVal" type="text" inputmode="decimal" placeholder="10" class="w-20 px-2.5 py-2 rounded-xl bg-white border border-emerald-400 text-xs font-num font-bold text-slate-900 text-center" />
                <label class="flex items-center gap-1 text-[11px] font-bold text-emerald-900 cursor-pointer"><input id="bulkSaveSupRule" type="checkbox" checked class="rounded" /> \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0644\u0644\u062c\u062f\u064a\u062f</label>
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">\u062a\u0637\u0628\u064a\u0642 \u0639\u0644\u0649 \u0627\u0644\u0623\u0633\u0639\u0627\u0631</button>
              </form>
            </div>
          </div>

          ${sec === 'add'
'@.Trim()
$adm = [regex]::Replace($adm, $bulkPat, $bulkRep)

# Add "+ قسم" quick button & Sub-category dropdown inside addProdForm
$adm = $adm.Replace(
  '<select id="pCat" class="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs">${getStoreCats().map(c => `<option value="${c}">${c}</option>`).join('''')}</select>',
  '<div class="flex gap-1"><select id="pCat" class="flex-1 px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold">${getStoreCats().map(c => `<option value="${c}">${c}</option>`).join('''')}</select><button type="button" id="quickAddCatInFormBtn" title="\u0625\u0636\u0627\u0641\u0629 \u0642\u0633\u0645 \u062c\u062f\u064a\u062f" class="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0">+ \u0642\u0633\u0645</button></div>'
)
$adm = $adm.Replace(
  '<input id="pSubCat" type="text" placeholder="\u0642\u0633\u0645 \u0641\u0631\u0639\u064a / \u0645\u0627\u0631\u0643\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs" />',
  '<div class="grid grid-cols-2 gap-2"><select id="pSubCatSel" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs"><option value="">\u2014 \u0642\u0633\u0645 \u0641\u0631\u0639\u064a \u0645\u0648\u062c\u0648\u062f \u2014</option></select><input id="pSubCat" type="text" placeholder="\u0623\u0648 \u0627\u0643\u062a\u0628 \u0642\u0633\u0645 \u0641\u0631\u0639\u064a \u062c\u062f\u064a\u062f" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs" /></div>'
)

# Bind subCat dropdown, quickAddCatInFormBtn & bulkPriceForm inside bindProducts
$bindHook = "document.getElementById('bulkCashbackForm')?.addEventListener('submit'"
$bindExtra = @'
const subMapAll = state.db.settings?.subCategories || {};
      const syncAddSubCats = () => {
        const scSel = document.getElementById('pSubCatSel');
        const cVal = document.getElementById('pCat')?.value || '';
        if (!scSel) return;
        const arr = Array.isArray(subMapAll[cVal]) ? subMapAll[cVal] : [];
        scSel.innerHTML = '<option value="">\u2014 \u0642\u0633\u0645 \u0641\u0631\u0639\u064a (\u0627\u062e\u062a\u064a\u0627\u0631\u064a) \u2014</option>' + arr.map(x => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
      };
      document.getElementById('pCat')?.addEventListener('change', syncAddSubCats);
      document.getElementById('pSubCatSel')?.addEventListener('change', (ev) => {
        const inp = document.getElementById('pSubCat');
        if (inp && ev.target.value) inp.value = ev.target.value;
      });
      syncAddSubCats();

      document.getElementById('quickAddCatInFormBtn')?.addEventListener('click', async () => {
        const nm = prompt('\u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u062c\u062f\u064a\u062f (\u0645\u062b\u0644: \u0633\u0627\u0639\u0627\u062a \u0630\u0643\u064a\u0629):');
        if (!nm || !nm.trim()) return;
        const cur = getStoreCats();
        if (!cur.includes(nm.trim())) {
          await adminApi('/api/admin/settings', 'PUT', { storeCategories: [...cur, nm.trim()] });
          showToast('\u2713 \u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0642\u0633\u0645', 'success');
          await loadAdminState();
        }
      });

      document.getElementById('bulkPriceForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const target = document.getElementById('bulkPriceTarget').value;
        const mode = document.getElementById('bulkPriceMode').value;
        const val = parseDec(document.getElementById('bulkPriceVal').value);
        const saveRule = Boolean(document.getElementById('bulkSaveSupRule')?.checked);
        if (!val) { showToast('\u0623\u062f\u062e\u0644 \u0642\u064a\u0645\u0629 \u0627\u0644\u0632\u064a\u0627\u062f\u0629 \u0623\u0648\u0644\u0627\u064b', 'error'); return; }
        if (!confirm(`\u062a\u0637\u0628\u064a\u0642 ${val > 0 ? '+' : ''}${val}${mode === 'percent' ? '%' : '$'} \u0639\u0644\u0649 \u0627\u0644\u0623\u0633\u0639\u0627\u0631\u061f`)) return;
        try {
          const r = await adminApi('/api/admin/products/bulk-price-markup', 'POST', { target, mode, value: val, saveSupplierRule: saveRule });
          showToast(`\u2713 \u062a\u0645 \u062a\u0639\u062f\u064a\u0644 \u0623\u0633\u0639\u0627\u0631 ${r.updated} \u0645\u0646\u062a\u062c \u0628\u0646\u062c\u0627\u062d!`, 'success');
          await loadAdminState();
        } catch (err) { showToast(err.message, 'error'); }
      });

      document.getElementById('bulkCashbackForm')?.addEventListener('submit'
'@.Trim()
$adm = $adm.Replace($bindHook, $bindExtra)
[System.IO.File]::WriteAllText("$PWD\admin.html", $adm, $utf8)

# --- 3. Update index.html, sw.js, version.json ---
foreach ($fn in @('index.html', 'v30_admin.js', 'v30_customer.js', 'v36_debts.js', 'sw.js')) {
  $p = "$PWD\$fn"
  if (Test-Path $p) {
    $c = [System.IO.File]::ReadAllText($p, $utf8)
    $c = $c -replace "APP_VERSION\s*=\s*'62'", "APP_VERSION = '63'" `
            -replace "'v62'", "'v63'" `
            -replace '>v62<', '>v63<' `
            -replace '\?v=62', '?v=63' `
            -replace 'rinawi-pwa-v62', 'rinawi-pwa-v63'
    [System.IO.File]::WriteAllText($p, $c, $utf8)
  }
}
[System.IO.File]::WriteAllText("$PWD\version.json", '{"v":"63"}', $utf8)

git add -A
git commit -m "v63: section-scoped cashback, category controls in add form, bulk price markup for imported items"
git push origin main
$wk | Set-Clipboard
Write-Host "V63 PUSHED + worker.js COPIED TO CLIPBOARD!" -ForegroundColor Green