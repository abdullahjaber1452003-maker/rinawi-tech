(function(){
  if (window.__v55DebtsLoaded) return;
  window.__v55DebtsLoaded = true;

  var STATE = null;
  var CAPTURED_HEADERS = {};
  try {
    var savedH = sessionStorage.getItem('v55_auth_hdrs');
    if (savedH) CAPTURED_HEADERS = JSON.parse(savedH) || {};
  } catch(e){}

  var loadingState = false;
  var formCurrency = 'USD';
  var activeTab = 'open';
  var sortBy = localStorage.getItem('rinawi_debts_sort') || 'newest';
  var searchQuery = '';

  var origFetch = window.fetch;
  window.fetch = function(input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/admin/') !== -1 && init && init.headers) {
        var h = init.headers;
        var changed = false;
        if (typeof h.forEach === 'function') {
          h.forEach(function(val, key){
            var lk = String(key).toLowerCase();
            if (lk !== 'content-type' && val) { CAPTURED_HEADERS[key] = val; changed = true; }
          });
        } else if (typeof h === 'object') {
          Object.keys(h).forEach(function(key){
            var lk = String(key).toLowerCase();
            if (lk !== 'content-type' && h[key]) { CAPTURED_HEADERS[key] = h[key]; changed = true; }
          });
        }
        if (changed) {
          try { sessionStorage.setItem('v55_auth_hdrs', JSON.stringify(CAPTURED_HEADERS)); } catch(e){}
        }
      }
      var p = origFetch.apply(this, arguments);
      if (url.indexOf('/api/admin/state') !== -1) {
        p.then(function(res){
          return res.clone().json().then(function(data){
            if (data && data.debts) {
              STATE = data; if (!window.__v55SyncedDebtors && data && data.debts && data.customers) { window.__v55SyncedDebtors = true; var _cSet = {}; data.customers.forEach(function(c){ _cSet[normAr(c.name)] = 1; }); var _miss = data.debts.some(function(d){ return d.customerName && !_cSet[normAr(d.customerName)]; }); if (_miss) { apiReq('/api/admin/debts/sync-customers', 'POST', {}).then(function(r){ if (r && r.added > 0) reloadState(); }).catch(function(){}); } } 
              setTimeout(function(){
                mountIfActive(true);
                patchOverviewDebts();
                updateSidebarBadge();
              }, 30);
            }
          }).catch(function(){});
        }).catch(function(){});
      }
      return p;
    } catch (e) {
      return origFetch.apply(this, arguments);
    }
  };

  function getApiBase() {
    if (window.RINAWI_CONFIG && window.RINAWI_CONFIG.API_BASE) return window.RINAWI_CONFIG.API_BASE.replace(/\/+$/, '');
    return 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  }

  function getFallbackAuth() {
    var out = {};
    var stores = [sessionStorage, localStorage];
    for (var s = 0; s < stores.length; s++) {
      try {
        var st = stores[s];
        for (var i = 0; i < st.length; i++) {
          var k = st.key(i);
          var lk = String(k || '').toLowerCase();
          var v = st.getItem(k);
          if (!v || v.length > 300) continue;
          if (lk.indexOf('token') !== -1 && !out['Authorization']) {
            out['Authorization'] = v.indexOf('Bearer ') === 0 ? v : ('Bearer ' + v);
          } else if (lk.indexOf('pin') !== -1 && v.length <= 24 && !out['X-Admin-Pin']) {
            out['X-Admin-Pin'] = v;
          }
        }
      } catch(e){}
    }
    return out;
  }

  function getRate() {
    return Number((STATE && STATE.settings && STATE.settings.lbpRate) || 89500) || 89500;
  }

  function normAr(s) {
    return String(s || '').trim().toLowerCase()
      .replace(/[\u0622\u0623\u0625]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064a')
      .replace(/[\u064b-\u065f\u0670]/g, '')
      .replace(/\s+/g, ' ');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) {
    var n = Number(v);
    return isNaN(n) ? 0 : n;
  }

  // Tolerant amount parser: accepts Arabic/Persian digits, comma/dot separators and spaces.
  function parseAmt(v) {
    if (v === null || v === undefined) return 0;
    var s = String(v).trim()
      .replace(/[\u0660-\u0669]/g, function(d){ return '0123456789'['\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d)]; })
      .replace(/[\u06f0-\u06f9]/g, function(d){ return '0123456789'['\u06f0\u06f1\u06f2\u06f3\u06f4\u06f5\u06f6\u06f7\u06f8\u06f9'.indexOf(d)]; })
      .replace(/[\u066b\u060c]/g, ',')
      .replace(/\u066c/g, ',')
      .replace(/\s+/g, '');
    if (s.indexOf('.') !== -1 && s.indexOf(',') !== -1) {
      s = s.replace(/,/g, '');
    } else if (s.indexOf(',') !== -1) {
      s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
    }
    s = s.replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function rawUsdTotal(d) {
    if (!d) return 0;
    if (d.totalAmount != null && d.totalAmount !== '') return num(d.totalAmount);
    if (d.total != null && d.total !== '') return num(d.total);
    if (d.totalUsd != null && d.totalUsd !== '') return num(d.totalUsd);
    return 0;
  }

  function rawUsdPaid(d) {
    if (!d) return 0;
    if (d.paidAmount != null && d.paidAmount !== '') return num(d.paidAmount);
    if (d.paid != null && d.paid !== '') return num(d.paid);
    if (d.paidUsd != null && d.paidUsd !== '') return num(d.paidUsd);
    return 0;
  }

  function debtNotes(d) {
    return String((d && (d.notes || d.note)) || '').trim();
  }

  function isLbpDebt(d) {
    return String(d && d.currency || 'USD').toUpperCase() === 'LBP';
  }

  function debtTotal(d) {
    if (isLbpDebt(d)) {
      if (d.totalLbp != null && d.totalLbp !== '' && num(d.totalLbp) > 0) return Math.round(num(d.totalLbp));
      return Math.round(rawUsdTotal(d) * (num(d.lbpRate) || getRate()));
    }
    return rawUsdTotal(d);
  }

  function debtPaid(d) {
    if (isLbpDebt(d)) {
      if (d.paidLbp != null && d.paidLbp !== '') return Math.round(num(d.paidLbp));
      return Math.round(rawUsdPaid(d) * (num(d.lbpRate) || getRate()));
    }
    return rawUsdPaid(d);
  }

  function debtRem(d) {
    return Math.max(0, debtTotal(d) - debtPaid(d));
  }

  function isDebtOpen(d) {
    if (!d) return false;
    if (d.status === 'settled' || d.status === 'paid') return false;
    return isLbpDebt(d) ? (debtRem(d) >= 1) : (debtRem(d) > 0.009);
  }

  function debtTs(d, idx) {
    if (d && d.createdAt) {
      var t = Date.parse(d.createdAt);
      if (!isNaN(t)) return t;
      var n = Number(d.createdAt);
      if (!isNaN(n) && n > 0) return n;
    }
    var m = String(d && d.id || '').match(/(\d{10,13})/);
    if (m) return Number(m[1]);
    return idx || 0;
  }

  function fmtUsd(v) { return '$' + num(v).toFixed(2); }
  function fmtLbp(v) { return Math.round(num(v)).toLocaleString('en-US') + ' \u0644.\u0644'; }
  function fmtAmt(v, cur) { return String(cur || 'USD').toUpperCase() === 'LBP' ? fmtLbp(v) : fmtUsd(v); }

  function apiReq(path, method, body) {
    var hdrs = { 'Content-Type': 'application/json' };
    var hasCaptured = Object.keys(CAPTURED_HEADERS).length > 0;
    var src = hasCaptured ? CAPTURED_HEADERS : getFallbackAuth();
    Object.keys(src).forEach(function(k){
      if (src[k]) hdrs[k] = src[k];
    });
    var opts = { method: method || 'GET', headers: hdrs };
    if (body !== undefined) opts.body = JSON.stringify(body);
    return origFetch(getApiBase() + path, opts).then(function(r){
      return r.text().then(function(txt){
        var j = null;
        try { j = JSON.parse(txt); } catch(e){}
        if (!r.ok) throw new Error((j && j.error) ? j.error : ('HTTP ' + r.status));
        return j || { ok: true };
      });
    });
  }

  function reloadState() {
    if (loadingState) return Promise.resolve(STATE);
    loadingState = true;
    return apiReq('/api/admin/state', 'GET').then(function(data){
      STATE = data; if (!window.__v55SyncedDebtors && data && data.debts && data.customers) { window.__v55SyncedDebtors = true; var _cSet = {}; data.customers.forEach(function(c){ _cSet[normAr(c.name)] = 1; }); var _miss = data.debts.some(function(d){ return d.customerName && !_cSet[normAr(d.customerName)]; }); if (_miss) { apiReq('/api/admin/debts/sync-customers', 'POST', {}).then(function(r){ if (r && r.added > 0) reloadState(); }).catch(function(){}); } } 
      loadingState = false;
      mountIfActive(true);
      updateSidebarBadge();
      patchOverviewDebts();
      return data;
    }).catch(function(err){
      loadingState = false;
      throw err;
    });
  }

  function updateSidebarBadge() {
    if (STATE && STATE.debts) {
      var openCount = STATE.debts.filter(isDebtOpen).length;
      var navs = document.querySelectorAll('aside button, aside a, nav button, nav a');
      for (var i = 0; i < navs.length; i++) {
        if ((navs[i].textContent || '').indexOf('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646') !== -1) {
          var b = navs[i].querySelector('span:last-child, .badge');
          if (b && /^\d+$/.test((b.textContent || '').trim()) && b.textContent.trim() !== String(openCount)) {
            b.textContent = String(openCount);
          }
        }
      }
    }
    var verBadges = document.querySelectorAll('header span, .topbar span, span');
    for (var j = 0; j < verBadges.length; j++) {
      var t = (verBadges[j].textContent || '').trim();
      if (/^v\d+$/.test(t) && t !== ('v' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '89'))) verBadges[j].textContent = ('v' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '89'));
    }
  }

  function patchOverviewDebts() {
    if (!STATE || !STATE.debts) return;
    var grandUsd = 0, grandLbp = 0;
    STATE.debts.forEach(function(d){
      if (!isDebtOpen(d)) return;
      if (isLbpDebt(d)) grandLbp += debtRem(d); else grandUsd += debtRem(d);
    });
    var els = document.querySelectorAll('main div, main p, main span');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest && el.closest('#v36DebtsRoot')) continue;
      if ((el.textContent || '').indexOf('\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0645\u0628\u0627\u0644\u063a \u0627\u0644\u0645\u062a\u0628\u0642\u064a\u0629 \u0644\u0643 \u0639\u0646\u062f \u0627\u0644\u0632\u0628\u0627\u0626\u0646') !== -1) {
        var box = el.parentElement;
        if (box && !box.getAttribute('data-v55-patched')) {
          box.setAttribute('data-v55-patched', '1');
          var big = box.querySelector('div:last-child, strong, span:last-child');
          if (big && big !== el) {
            big.innerHTML = '<span style="color:#be123c;">' + fmtUsd(grandUsd) + '</span>'
              + (grandLbp > 0 ? ' <span style="font-size:14px;color:#b45309;margin-right:8px;">+ ' + fmtLbp(grandLbp) + '</span>' : '');
          }
        }
        break;
      }
    }
  }

  function getSavedContacts() {
    var map = {};
    var list = [];
    function add(name, phone) {
      var n = String(name || '').trim();
      if (!n) return;
      var k = normAr(n);
      var p = String(phone || '').trim();
      if (p.indexOf('00') === 0 && p.length === 8) p = '';
      if (!map[k]) {
        map[k] = { name: n, phone: p };
        list.push(map[k]);
      } else if (!map[k].phone && p) {
        map[k].phone = p;
      }
    }
    ((STATE && STATE.debts) || []).forEach(function(d){ add(d.customerName, d.customerPhone); });
    ((STATE && STATE.customers) || []).forEach(function(c){ add(c.name, c.phone); });
    list.sort(function(a, b){ return a.name.localeCompare(b.name, 'ar'); });
    return list;
  }

  function injectStyles() {
    if (document.getElementById('v55DebtsStyle')) return;
    var st = document.createElement('style');
    st.id = 'v55DebtsStyle';
    st.textContent = ''
      + '#v36DebtsRoot{direction:rtl;font-family:inherit;max-width:1180px;margin:0 auto;}'
      + '.v55-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px;box-shadow:0 2px 10px rgba(15,23,42,.04);}'
      + '.v55-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;}'
      + '.v55-totals{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}'
      + '.v55-pill-usd{background:#ffe4e6;color:#be123c;font-weight:800;padding:7px 14px;border-radius:999px;font-size:14px;}'
      + '.v55-pill-lbp{background:#fef3c7;color:#b45309;font-weight:800;padding:7px 14px;border-radius:999px;font-size:14px;}'
      + '.v55-form{background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:14px;}'
      + '.v55-cur-bar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;}'
      + '.v55-cur-tog{display:inline-flex;background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:3px;gap:4px;}'
      + '.v55-cur-btn{border:none;background:transparent;padding:6px 14px;border-radius:8px;font-weight:700;cursor:pointer;font-size:13px;color:#475569;}'
      + '.v55-cur-btn.active-usd{background:#2563eb;color:#fff;}'
      + '.v55-cur-btn.active-lbp{background:#f59e0b;color:#fff;}'
      + '.v55-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}'
      + '@media(max-width:760px){.v55-grid{grid-template-columns:1fr;}}'
      + '.v55-in{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;font-size:14px;font-family:inherit;}'
      + '.v55-btn-add{background:#e11d48;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:800;cursor:pointer;font-size:14px;white-space:nowrap;}'
      + '.v55-btn-add:hover{background:#be123c;}'
      + '.v55-sug-wrap{position:relative;}'
      + '.v55-sug{position:absolute;top:100%;right:0;left:0;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,.12);z-index:50;max-height:210px;overflow-y:auto;display:none;margin-top:4px;}'
      + '.v55-sug-item{padding:8px 12px;cursor:pointer;display:flex;justify-content:space-between;font-size:13px;border-bottom:1px solid #f1f5f9;}'
      + '.v55-sug-item:hover{background:#eff6ff;}'
      + '.v55-tabs{display:flex;gap:6px;flex-wrap:wrap;}'
      + '.v55-tab{border:1px solid #cbd5e1;background:#fff;color:#334155;padding:6px 12px;border-radius:10px;font-weight:800;cursor:pointer;font-size:12px;}'
      + '.v55-tab.active-open{background:#e11d48;color:#fff;border-color:#e11d48;}'
      + '.v55-tab.active-paid{background:#15803d;color:#fff;border-color:#15803d;}'
      + '.v55-topbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;}'
      + '.v55-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0;}'
      + '.v55-search{flex:1;min-width:190px;}'
      + '.v55-sort{width:auto;min-width:160px;}'
      + '.v55-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}'
      + '@media(min-width:1280px){.v55-cards{grid-template-columns:repeat(3,minmax(0,1fr));}}'
      + '@media(max-width:860px){.v55-cards{grid-template-columns:1fr;}}'
      + '.v55-cust{border:1px solid #fecdd3;background:#fff;border-radius:12px;padding:11px;display:flex;flex-direction:column;gap:7px;}'
      + '.v55-cust.paid-card{border-color:#bbf7d0;background:#f0fdf4;}'
      + '.v55-cust-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;}'
      + '.v55-cust-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}'
      + '.v55-b-usd{background:#e11d48;color:#fff;font-weight:800;padding:4px 12px;border-radius:999px;font-size:13px;}'
      + '.v55-b-lbp{background:#d97706;color:#fff;font-weight:800;padding:4px 12px;border-radius:999px;font-size:13px;}'
      + '.v55-b-paid{background:#15803d;color:#fff;font-weight:800;padding:4px 12px;border-radius:999px;font-size:13px;}'
      + '.v55-btn{border:none;border-radius:8px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit;}'
      + '.v55-btn-pay{background:#15803d;color:#fff;}'
      + '.v55-btn-hist{background:#1e293b;color:#fff;}'
      + '.v55-btn-wa{background:#16a34a;color:#fff;text-decoration:none;display:inline-flex;align-items:center;padding:5px 9px;border-radius:8px;font-size:13px;}'
      + '.v55-btn-edit{background:#dbeafe;color:#1d4ed8;}'
      + '.v55-btn-del{background:#fee2e2;color:#b91c1c;}'
      + '.v55-item{border:1px solid #e2e8f0;border-radius:9px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;background:#fafafa;}'
      + '.v55-item-lbp{border-right:4px solid #f59e0b;}'
      + '.v55-item-usd{border-right:4px solid #e11d48;}'
      + '.v55-item-paid{border-right:4px solid #16a34a;background:#fff;}'
      + '.v55-modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;z-index:9999;padding:14px;direction:rtl;}'
      + '.v55-modal{background:#fff;border-radius:16px;padding:18px;width:100%;max-width:460px;max-height:88vh;overflow-y:auto;box-shadow:0 20px 50px rgba(0,0,0,.25);}'
      + '.v55-modal .v55-grid{grid-template-columns:1fr 1fr;gap:8px;}'
      + '.v55-col-2{grid-column:1/-1;}'
      + '.v55-modal .v55-form{padding:0;border:none;background:transparent;}'
      + '.v58-chartbox{border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;margin-top:10px;padding:7px 12px;}'
      + '.v58-chartbox summary{cursor:pointer;font-size:12px;font-weight:800;color:#0f172a;display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;list-style:none;}'
      + '.v58-chartbox summary::-webkit-details-marker{display:none;}'
      + '.v58-chartbox summary:before{content:"\\25BE";font-size:11px;color:#64748b;margin-left:2px;transition:transform .15s;display:inline-block;}'
      + '.v58-chartbox[open] summary:before{transform:rotate(180deg);}'
      + '.v58-chartwrap{position:relative;height:140px;margin-top:6px;}'
      + '@media(max-width:600px){.v58-chartwrap{height:120px;}}';
    document.head.appendChild(st);
  }

  function updateFormCurrencyUI() {
    var bUsd = document.getElementById('v36CurUsd');
    var bLbp = document.getElementById('v36CurLbp');
    var tot = document.getElementById('v36Total');
    var paid = document.getElementById('v36Paid');
    var hint = document.getElementById('v36CurHint');
    if (bUsd) bUsd.className = 'v55-cur-btn' + (formCurrency === 'USD' ? ' active-usd' : '');
    if (bLbp) bLbp.className = 'v55-cur-btn' + (formCurrency === 'LBP' ? ' active-lbp' : '');
    if (tot) {
      tot.placeholder = formCurrency === 'LBP' ? '\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a (\u0644.\u0644)' : '\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a $';
    }
    if (paid) {
      paid.placeholder = formCurrency === 'LBP' ? '\u0627\u0644\u0645\u062f\u0641\u0648\u0639 \u0644.\u0644 (0)' : '\u0627\u0644\u0645\u062f\u0641\u0648\u0639 $ (0)';
    }
    if (hint) {
      hint.textContent = formCurrency === 'LBP'
        ? '\u0633\u064a\u064f\u062d\u0641\u0638 \u0647\u0630\u0627 \u0627\u0644\u062f\u064a\u0646 \u0628\u0627\u0644\u0644\u064a\u0631\u0629 \u0627\u0644\u0644\u0628\u0646\u0627\u0646\u064a\u0629 (\u0644.\u0644) \u0645\u0646\u0641\u0635\u0644\u0627\u064b \u0639\u0646 \u0627\u0644\u062f\u0648\u0644\u0627\u0631'
        : '\u0633\u064a\u064f\u062d\u0641\u0638 \u0647\u0630\u0627 \u0627\u0644\u062f\u064a\u0646 \u0628\u0627\u0644\u062f\u0648\u0644\u0627\u0631 ($)';
      hint.style.color = formCurrency === 'LBP' ? '#b45309' : '#1d4ed8';
    }
  }

  function buildShell(root) {
    root.innerHTML = ''
      + '<div class="v55-card">'
      + '  <div class="v55-head">'
      + '    <div>'
      + '      <div style="font-size:18px;font-weight:900;color:#0f172a;">\ud83d\udcd2 \u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646 \u0648\u0627\u0644\u0639\u0631\u0627\u0628\u064a\u0646</div>'
      + '      <div style="font-size:11px;color:#64748b;">\u0627\u0644\u062f\u0648\u0644\u0627\u0631 \u0644\u062d\u0627\u0644 \u0648\u0627\u0644\u0644\u0628\u0646\u0627\u0646\u064a \u0644\u062d\u0627\u0644 \u2022 \u062d\u0641\u0638 \u062a\u0644\u0642\u0627\u0626\u064a \u0644\u0644\u0623\u0633\u0645\u0627\u0621 \u2022 \u0633\u062c\u0644 \u0643\u0627\u0645\u0644 \u0644\u0644\u062f\u0641\u0639\u0627\u062a</div>'
      + '    </div>'
      + '    <div class="v55-totals" id="v55TotalsBar"></div>'
      + '  </div>'
      + '  <div class="v55-topbar">'
      + '    <div class="v55-tabs">'
      + '      <button type="button" id="v55TabOpen" class="v55-tab">\ud83d\udd34 \u0627\u0644\u062f\u064a\u0648\u0646 \u0627\u0644\u0645\u0641\u062a\u0648\u062d\u0629</button>'
      + '      <button type="button" id="v55TabPaid" class="v55-tab">\u2705 \u0627\u0644\u0645\u062f\u0641\u0648\u0639\u0629 \u0648\u0627\u0644\u0633\u062c\u0644</button>'
      + '    </div>'
      + '    <div class="v55-toolbar">'
      + '      <input id="v36Search" class="v55-in v55-search" value="' + esc(searchQuery) + '" placeholder="\ud83d\udd0d \u0627\u0628\u062d\u062b \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0647\u0627\u062a\u0641 \u0623\u0648 \u0627\u0644\u0628\u064a\u0627\u0646...">'
      + '      <select id="v36Sort" class="v55-in v55-sort">'
      + '        <option value="newest"' + (sortBy === 'newest' ? ' selected' : '') + '>\ud83d\udd52 \u0627\u0644\u0623\u062d\u062f\u062b \u0625\u0636\u0627\u0641\u0629\u064b</option>'
      + '        <option value="oldest"' + (sortBy === 'oldest' ? ' selected' : '') + '>\ud83d\udcc5 \u0627\u0644\u0623\u0642\u062f\u0645 \u0625\u0636\u0627\u0641\u0629\u064b</option>'
      + '        <option value="desc"' + (sortBy === 'desc' ? ' selected' : '') + '>\u2b07\ufe0f \u0645\u0646 \u0627\u0644\u0623\u0643\u062b\u0631 \u0644\u0644\u0623\u0642\u0644</option>'
      + '        <option value="asc"' + (sortBy === 'asc' ? ' selected' : '') + '>\u2b06\ufe0f \u0645\u0646 \u0627\u0644\u0623\u0642\u0644 \u0644\u0644\u0623\u0643\u062b\u0631</option>'
      + '        <option value="name"' + (sortBy === 'name' ? ' selected' : '') + '>\ud83d\udd24 \u062d\u0633\u0628 \u0627\u0644\u0627\u0633\u0645 (\u0623 - \u064a)</option>'
      + '      </select>'
      + '      <button type="button" id="v55AddBtn" class="v55-btn-add">+ \u0625\u0636\u0627\u0641\u0629 \u062f\u064a\u0646 / \u0639\u0631\u0628\u0648\u0646</button>'
      + '    </div>'
      + '  </div>'
      + '  <div class="v55-cards" id="v55Cards"></div>'
      + '  <details class="v58-chartbox" id="v58ChartBox">'
      + '    <summary><span>\ud83d\udcca \u0627\u0644\u0631\u0633\u0645 \u0627\u0644\u0628\u064a\u0627\u0646\u064a \u0627\u0644\u064a\u0648\u0645\u064a (\u0622\u062e\u0631 14 \u064a\u0648\u0645)</span><span id="v58ChartSum"></span></summary>'
      + '    <div class="v58-chartwrap"><canvas id="v58DebtsChart"></canvas></div>'
      + '  </details>'
      + '</div>';

    bindShellEvents();
    renderBodyOnly();
  }

  function buildAddFormHtml() {
    var contacts = getSavedContacts();
    var opts = '<option value="">\u2014 \u0627\u062e\u062a\u0631 \u0627\u0633\u0645\u0627\u064b \u0645\u062d\u0641\u0648\u0638\u0627\u064b (' + contacts.length + ') \u2014</option>'
      + contacts.map(function(c){
          return '<option value="' + esc(c.name) + '" data-phone="' + esc(c.phone) + '">' + esc(c.name) + (c.phone ? ' (' + esc(c.phone) + ')' : '') + '</option>';
        }).join('');
    return ''
      + '<div class="v55-cur-bar">'
      + '  <div style="font-weight:800;color:#0f172a;font-size:14px;">+ \u0625\u0636\u0627\u0641\u0629 \u062f\u064a\u0646 \u0623\u0648 \u0639\u0631\u0628\u0648\u0646 \u062c\u062f\u064a\u062f</div>'
      + '  <div class="v55-cur-tog">'
      + '    <button type="button" id="v36CurUsd" class="v55-cur-btn">$ \u062f\u0648\u0644\u0627\u0631</button>'
      + '    <button type="button" id="v36CurLbp" class="v55-cur-btn">\u0644.\u0644 \u0644\u0628\u0646\u0627\u0646\u064a</button>'
      + '  </div>'
      + '</div>'
      + '<div class="v55-grid">'
      + '  <select id="v36Sel" class="v55-in v55-col-2">' + opts + '</select>'
      + '  <div class="v55-sug-wrap v55-col-2">'
      + '    <input id="v36Name" class="v55-in" autocomplete="off" placeholder="\u0623\u0648 \u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0632\u0628\u0648\u0646 (\u064a\u0642\u062a\u0631\u062d \u0644\u0643 \u0627\u0644\u0623\u0642\u0631\u0628 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b)...">'
      + '    <div id="v36NameSug" class="v55-sug"></div>'
      + '  </div>'
      + '  <input id="v36Phone" class="v55-in" inputmode="tel" placeholder="\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)">'
      + '  <select id="v36Type" class="v55-in">'
      + '    <option value="debt">\u062f\u064a\u0646 / \u062d\u0633\u0627\u0628 \u0645\u0641\u062a\u0648\u062d</option>'
      + '    <option value="deposit">\u0639\u0631\u0628\u0648\u0646 / \u062f\u0641\u0639\u0629 \u0645\u0633\u0628\u0642\u0629</option>'
      + '  </select>'
      + '  <input id="v36Title" class="v55-in v55-col-2" placeholder="\u0627\u0644\u0628\u064a\u0627\u0646 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a: \u0644\u0627\u0628\u062a\u0648\u0628\u060c \u0634\u0627\u0634\u0629...)">'
      + '  <input id="v36Note" class="v55-in v55-col-2" placeholder="\u0645\u0644\u0627\u062d\u0638\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)...">'
      + '  <input id="v36Total" type="text" inputmode="decimal" autocomplete="off" class="v55-in" placeholder="\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a $">'
      + '  <input id="v36Paid" type="text" inputmode="decimal" autocomplete="off" class="v55-in" placeholder="\u0627\u0644\u0645\u062f\u0641\u0648\u0639 (0)">'
      + '  <input id="v36Due" type="date" class="v55-in">'
      + '  <button type="submit" class="v55-btn-add">+ \u062a\u0633\u062c\u064a\u0644 \u0641\u064a \u0627\u0644\u062f\u0641\u062a\u0631</button>'
      + '</div>'
      + '<div id="v36CurHint" class="v55-col-2" style="font-size:12px;margin-top:8px;font-weight:700;"></div>';
  }

  function openAddModal() {
    closeModal();
    formCurrency = 'USD';
    var bg = document.createElement('div');
    bg.id = 'v55ModalBg';
    bg.className = 'v55-modal-bg';
    bg.innerHTML = ''
      + '<div class="v55-modal">'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">'
      + '    <strong style="font-size:16px;">\ud83d\udcd2 \u0625\u0636\u0627\u0641\u0629 \u062f\u064a\u0646 \u0623\u0648 \u0639\u0631\u0628\u0648\u0646</strong>'
      + '    <button type="button" id="v55MClose" style="border:none;background:none;font-size:20px;cursor:pointer;">\u00d7</button>'
      + '  </div>'
      + '  <form id="v36AddForm" class="v55-form" novalidate>' + buildAddFormHtml() + '</form>'
      + '</div>';
    document.body.appendChild(bg);
    document.getElementById('v55MClose').onclick = closeModal;
    bg.onclick = function(e){ if (e.target === bg) closeModal(); };

    updateFormCurrencyUI();

    var bUsd = document.getElementById('v36CurUsd');
    var bLbp = document.getElementById('v36CurLbp');
    if (bUsd) bUsd.onclick = function(){ formCurrency = 'USD'; updateFormCurrencyUI(); };
    if (bLbp) bLbp.onclick = function(){ formCurrency = 'LBP'; updateFormCurrencyUI(); };

    var sel = document.getElementById('v36Sel');
    var nameIn = document.getElementById('v36Name');
    var phoneIn = document.getElementById('v36Phone');
    var sugBox = document.getElementById('v36NameSug');

    if (sel) sel.onchange = function(){
      var opt = sel.options[sel.selectedIndex];
      if (sel.value) {
        nameIn.value = sel.value;
        var p = opt && opt.getAttribute('data-phone');
        phoneIn.value = p || '';
      }
      if (sugBox) sugBox.style.display = 'none';
    };

    if (nameIn && sugBox) {
      function showSugs() {
        var q = normAr(nameIn.value);
        if (!q) { sugBox.style.display = 'none'; return; }
        var contacts = getSavedContacts();
        var matches = contacts.filter(function(c){
          return normAr(c.name).indexOf(q) !== -1 || (c.phone && c.phone.indexOf(q) !== -1);
        }).sort(function(a, b){
          var as = normAr(a.name).indexOf(q) === 0 ? 0 : 1;
          var bs = normAr(b.name).indexOf(q) === 0 ? 0 : 1;
          return as - bs || a.name.localeCompare(b.name, 'ar');
        }).slice(0, 8);
        if (!matches.length) { sugBox.style.display = 'none'; return; }
        sugBox.innerHTML = matches.map(function(c, i){
          return '<div class="v55-sug-item" data-idx="' + i + '"><strong>' + esc(c.name) + '</strong><span style="color:#64748b;">' + esc(c.phone || '') + '</span></div>';
        }).join('');
        sugBox.style.display = 'block';
        Array.prototype.forEach.call(sugBox.querySelectorAll('.v55-sug-item'), function(el, idx){
          el.onmousedown = function(ev){
            ev.preventDefault();
            nameIn.value = matches[idx].name;
            phoneIn.value = matches[idx].phone || '';
            if (sel) sel.value = matches[idx].name;
            sugBox.style.display = 'none';
          };
        });
      }
      nameIn.oninput = showSugs;
      nameIn.onfocus = showSugs;
      nameIn.onblur = function(){ setTimeout(function(){ sugBox.style.display = 'none'; }, 160); };
    }

    var form = document.getElementById('v36AddForm');
    if (form) form.onsubmit = function(ev){
      ev.preventDefault();
      var cname = (nameIn.value || sel.value || '').trim();
      var totalVal = parseAmt(document.getElementById('v36Total').value);
      var paidVal = parseAmt(document.getElementById('v36Paid').value);
      if (!cname) { alert('\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u0632\u0628\u0648\u0646 \u0623\u0648 \u0627\u062e\u062a\u0631\u0647 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629.'); return; }
      if (!(totalVal > 0)) {
        document.getElementById('v36Total').focus();
        alert('\u0623\u062f\u062e\u0644 \u0627\u0644\u0645\u0628\u0644\u063a \u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645 (\u0645\u062b\u0627\u0644: 1500000).');
        return;
      }
      if (paidVal > totalVal) paidVal = totalVal;
      var type = document.getElementById('v36Type').value || 'debt';
      var title = (document.getElementById('v36Title').value || '').trim()
        || (type === 'deposit' ? '\u0639\u0631\u0628\u0648\u0646' : '\u062f\u064a\u0646 \u0639\u0627\u0645');
      var rate = getRate();
      var notesTxt = (document.getElementById('v36Note').value || '').trim();
      var payload = {
        customerName: cname,
        customerPhone: (phoneIn.value || '').trim(),
        type: type,
        title: title,
        notes: notesTxt,
        note: notesTxt,
        dueDate: (document.getElementById('v36Due').value || '').trim(),
        currency: formCurrency,
        lbpRate: rate
      };
      if (formCurrency === 'LBP') {
        payload.totalLbp = Math.round(totalVal);
        payload.paidLbp = Math.round(paidVal);
        payload.totalAmount = Number((payload.totalLbp / rate).toFixed(2));
        payload.paidAmount = Number((payload.paidLbp / rate).toFixed(2));
      } else {
        payload.totalAmount = totalVal;
        payload.paidAmount = paidVal;
      }
      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      apiReq('/api/admin/debts', 'POST', payload).then(function(){
        closeModal();
        activeTab = 'open';
        return reloadState();
      }).catch(function(err){
        alert(err.message || 'Error');
        if (btn) btn.disabled = false;
      });
    };

    setTimeout(function(){ if (nameIn) nameIn.focus(); }, 80);
  }

  function refreshSavedDropdown() {
    var sel = document.getElementById('v36Sel');
    if (!sel) return;
    var curVal = sel.value;
    var contacts = getSavedContacts();
    sel.innerHTML = '<option value="">\u2014 \u0627\u062e\u062a\u0631 \u0627\u0633\u0645\u0627\u064b \u0645\u062d\u0641\u0648\u0638\u0627\u064b (' + contacts.length + ') \u2014</option>'
      + contacts.map(function(c){
          return '<option value="' + esc(c.name) + '" data-phone="' + esc(c.phone) + '">' + esc(c.name) + (c.phone ? ' (' + esc(c.phone) + ')' : '') + '</option>';
        }).join('');
    if (curVal) sel.value = curVal;
  }

  function bindShellEvents() {
    var tOpen = document.getElementById('v55TabOpen');
    var tPaid = document.getElementById('v55TabPaid');
    if (tOpen) tOpen.onclick = function(){ activeTab = 'open'; renderBodyOnly(); };
    if (tPaid) tPaid.onclick = function(){ activeTab = 'paid'; renderBodyOnly(); };

    var searchIn = document.getElementById('v36Search');
    if (searchIn) searchIn.oninput = function(){
      searchQuery = searchIn.value;
      renderBodyOnly();
    };

    var sortSel = document.getElementById('v36Sort');
    if (sortSel) sortSel.onchange = function(){
      sortBy = sortSel.value;
      localStorage.setItem('rinawi_debts_sort', sortBy);
      renderBodyOnly();
    };

    var addBtn = document.getElementById('v55AddBtn');
    if (addBtn) addBtn.onclick = openAddModal;

    var chartBox = document.getElementById('v58ChartBox');
    if (chartBox) chartBox.ontoggle = function(){ renderBodyOnly(); };
  }

  function renderBodyOnly() {
    try {
      var cEl = document.getElementById('v58DebtsChart');
      if (cEl && STATE) {
        var days = [], dMap = {}, pMap = {};
        for (var di = 13; di >= 0; di--) {
          var dt = new Date(Date.now() - di * 86400000).toISOString().slice(0, 10);
          days.push(dt); dMap[dt] = 0; pMap[dt] = 0;
        }
        (STATE.debts || []).forEach(function(d){
          var cd = String(d.createdAt || '').slice(0, 10);
          if (dMap[cd] !== undefined) dMap[cd] += Number(d.totalAmount || 0);
          (d.payments || []).forEach(function(p){
            var pd = String(p.date || '').slice(0, 10);
            if (pMap[pd] !== undefined) pMap[pd] += Number(p.amountUsd || 0);
          });
        });
        var dArr = days.map(function(k){ return Number(dMap[k].toFixed(2)); });
        var pArr = days.map(function(k){ return Number(pMap[k].toFixed(2)); });
        var netArr = days.map(function(k, idx){ return Number((dArr[idx] - pArr[idx]).toFixed(2)); });
        var sumEl = document.getElementById('v58ChartSum');
        if (sumEl) {
          var td = dArr.reduce(function(a,b){return a+b;},0), tp = pArr.reduce(function(a,b){return a+b;},0);
          sumEl.textContent = '\u062a\u0633\u062c\u064a\u0644: $' + td.toFixed(2) + ' \u2022 \u062f\u0641\u0639\u0627\u062a: $' + tp.toFixed(2) + ' \u2022 \u0627\u0644\u0641\u0631\u0642: $' + (td - tp).toFixed(2);
        }
        if (window.__v58DebtChartInst) { window.__v58DebtChartInst.destroy(); window.__v58DebtChartInst = null; }
        if (cEl.offsetWidth > 0 && window.Chart) {
          window.__v58DebtChartInst = new window.Chart(cEl, {
            data: {
              labels: days.map(function(k){ return k.slice(5); }),
              datasets: [
                { type: 'bar', label: '\u062f\u064a\u0648\u0646 \u062c\u062f\u064a\u062f\u0629 ($)', data: dArr, backgroundColor: 'rgba(225,29,72,0.8)', borderRadius: 4 },
                { type: 'bar', label: '\u062f\u0641\u0639\u0627\u062a \u0645\u062d\u0635\u0644\u0629 ($)', data: pArr, backgroundColor: 'rgba(22,163,74,0.8)', borderRadius: 4 },
                { type: 'line', label: '\u0627\u0644\u0641\u0631\u0642 \u0627\u0644\u064a\u0648\u0645\u064a ($)', data: netArr, borderColor: '#2563eb', tension: 0.3, pointRadius: 3 }
              ]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }, scales: { y: { beginAtZero: true } } }
          });
        }
      }
    } catch(e){}
    var totalsBar = document.getElementById('v55TotalsBar');
    var cardsEl = document.getElementById('v55Cards');
    if (!totalsBar || !cardsEl || !STATE) return;

    var rate = getRate();
    var allWrapped = (STATE.debts || []).map(function(d, idx){
      return { d: d, idx: idx, ts: debtTs(d, idx), open: isDebtOpen(d) };
    });
    var openList = allWrapped.filter(function(x){ return x.open; });
    var paidList = allWrapped.filter(function(x){ return !x.open; });

    var tOpen = document.getElementById('v55TabOpen');
    var tPaid = document.getElementById('v55TabPaid');
    if (tOpen) {
      tOpen.className = 'v55-tab' + (activeTab === 'open' ? ' active-open' : '');
      tOpen.textContent = '\ud83d\udd34 \u0627\u0644\u062f\u064a\u0648\u0646 \u0627\u0644\u0645\u0641\u062a\u0648\u062d\u0629 (' + openList.length + ')';
    }
    if (tPaid) {
      tPaid.className = 'v55-tab' + (activeTab === 'paid' ? ' active-paid' : '');
      tPaid.textContent = '\u2705 \u0627\u0644\u0645\u062f\u0641\u0648\u0639\u0629 \u0648\u0627\u0644\u0633\u062c\u0644 (' + paidList.length + ')';
    }

    var grandUsd = 0, grandLbp = 0;
    openList.forEach(function(x){
      var rem = debtRem(x.d);
      if (isLbpDebt(x.d)) grandLbp += rem; else grandUsd += rem;
    });
    totalsBar.innerHTML = ''
      + '<span class="v55-pill-usd">\u0645\u062c\u0645\u0648\u0639 \u0627\u0644\u062f\u0648\u0644\u0627\u0631: ' + fmtUsd(grandUsd) + '</span>'
      + '<span class="v55-pill-lbp">\u0645\u062c\u0645\u0648\u0639 \u0627\u0644\u0644\u0628\u0646\u0627\u0646\u064a: ' + fmtLbp(grandLbp) + '</span>';

    var targetList = activeTab === 'paid' ? paidList : openList;
    var groupsMap = {};
    var groups = [];

    targetList.forEach(function(x){
      var d = x.d;
      var rem = debtRem(d);
      var tot = debtTotal(d);
      var lbp = isLbpDebt(d);
      var k = normAr(d.customerName || '\u0628\u062f\u0648\u0646 \u0627\u0633\u0645');
      if (!groupsMap[k]) {
        groupsMap[k] = {
          key: k,
          name: d.customerName || '\u0628\u062f\u0648\u0646 \u0627\u0633\u0645',
          phone: d.customerPhone || '',
          remUsd: 0, remLbp: 0,
          paidUsd: 0, paidLbp: 0,
          latestTs: x.ts, oldestTs: x.ts,
          items: []
        };
        groups.push(groupsMap[k]);
      }
      var g = groupsMap[k];
      if (!g.phone && d.customerPhone) g.phone = d.customerPhone;
      if (!g.phone) {
        var cList = (window.__rinawiState && window.__rinawiState.customers) || [];
        var cm = cList.find(function(c){ return normAr(c.name) === normAr(g.name) && c.phone; });
        if (cm) g.phone = cm.phone;
      }
      if (lbp) { g.remLbp += rem; g.paidLbp += tot; } else { g.remUsd += rem; g.paidUsd += tot; }
      if (x.ts > g.latestTs) g.latestTs = x.ts;
      if (x.ts < g.oldestTs) g.oldestTs = x.ts;
      g.items.push(x);
    });

    var q = normAr(searchQuery);
    var filtered = groups.filter(function(g){
      if (!q) return true;
      if (normAr(g.name).indexOf(q) !== -1) return true;
      if (g.phone && g.phone.indexOf(q) !== -1) return true;
      return g.items.some(function(x){
        return normAr(x.d.title).indexOf(q) !== -1 || normAr(debtNotes(x.d)).indexOf(q) !== -1;
      });
    });

    filtered.sort(function(a, b){
      if (sortBy === 'newest') return b.latestTs - a.latestTs;
      if (sortBy === 'oldest') return a.oldestTs - b.oldestTs;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'ar');
      var av = activeTab === 'paid' ? (a.paidUsd + a.paidLbp / rate) : (a.remUsd + a.remLbp / rate);
      var bv = activeTab === 'paid' ? (b.paidUsd + b.paidLbp / rate) : (b.remUsd + b.remLbp / rate);
      return sortBy === 'asc' ? (av - bv) : (bv - av);
    });

    if (!filtered.length) {
      cardsEl.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:28px;">'
        + (activeTab === 'paid' ? '\u0644\u0627 \u062a\u0648\u062c\u062f \u062f\u064a\u0648\u0646 \u0645\u062f\u0641\u0648\u0639\u0629 \u0628\u0639\u062f.' : '\u0644\u0627 \u062a\u0648\u062c\u062f \u062f\u064a\u0648\u0646 \u0645\u0641\u062a\u0648\u062d\u0629 \u0645\u0637\u0627\u0628\u0642\u0629.')
        + '</div>';
      return;
    }

    cardsEl.innerHTML = filtered.map(function(g, gi){
      var sortedItems = g.items.slice().sort(function(a, b){
        return sortBy === 'oldest' ? (a.ts - b.ts) : (b.ts - a.ts);
      });

      var waHtml = '';
      if (activeTab === 'open' && g.phone) {
        var cleanPh = g.phone.replace(/[^\d]/g, '');
        if (cleanPh.length === 8 && cleanPh[0] !== '0') cleanPh = '961' + cleanPh;
        else if (cleanPh.length === 8 && cleanPh[0] === '0') cleanPh = '961' + cleanPh.slice(1);
        var parts = [];
        if (g.remUsd > 0) parts.push(fmtUsd(g.remUsd));
        if (g.remLbp > 0) parts.push(fmtLbp(g.remLbp));
        var msg = '\u0645\u0631\u062d\u0628\u0627 ' + g.name + '\u060c \u062a\u0630\u0643\u064a\u0631 \u0644\u0637\u064a\u0641 \u0645\u0646 Rinawi Tech \u0628\u0627\u0644\u0631\u0635\u064a\u062f \u0627\u0644\u0645\u062a\u0628\u0642\u064a: ' + parts.join(' + ');
        waHtml = '<a class="v55-btn-wa" target="rinawi_wa_tab" href="https://web.whatsapp.com/send?phone=' + cleanPh + '&text=' + encodeURIComponent(msg) + '" title="\u062a\u0630\u0643\u064a\u0631 \u0648\u0627\u062a\u0633\u0627\u0628">\ud83d\udcac</a>';
      }

      var itemsHtml = sortedItems.map(function(x){
        var d = x.d;
        var lbp = isLbpDebt(d);
        var cur = lbp ? 'LBP' : 'USD';
        var tot = debtTotal(d);
        var pd = debtPaid(d);
        var rm = debtRem(d);
        var nt = debtNotes(d);
        var itemCls = activeTab === 'paid' ? 'v55-item-paid' : (lbp ? 'v55-item-lbp' : 'v55-item-usd');
        return ''
          + '<div class="v55-item ' + itemCls + '">'
          + '  <div>'
          + '    <div style="font-weight:800;font-size:14px;color:#0f172a;">'
          + (activeTab === 'paid' ? '\u2705 ' : (d.type === 'deposit' ? '\ud83d\udcdd ' : '\ud83d\udcd2 ')) + esc(d.title || '\u062f\u064a\u0646 \u0639\u0627\u0645')
          + (lbp ? ' <span style="background:#fef3c7;color:#b45309;font-size:11px;padding:1px 6px;border-radius:6px;font-weight:800;">\u0644.\u0644</span>' : '')
          + '    </div>'
          + '    <div style="font-size:12px;color:#64748b;margin-top:2px;">'
          + '      \u0625\u062c\u0645\u0627\u0644\u064a ' + fmtAmt(tot, cur) + ' \u2022 \u0645\u062f\u0641\u0648\u0639 ' + fmtAmt(pd, cur)
          + (activeTab === 'open' ? ' \u2022 <strong style="color:' + (lbp ? '#b45309' : '#be123c') + ';">\u0645\u062a\u0628\u0642\u064a ' + fmtAmt(rm, cur) + '</strong>' : ' \u2022 <strong style="color:#15803d;">\u0645\u062f\u0641\u0648\u0639 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</strong>')
          + '    </div>'
          + (nt ? '<div style="font-size:12px;color:#475569;margin-top:2px;">\ud83d\udccc ' + esc(nt) + '</div>' : '')
          + (d.dueDate ? '<div style="font-size:11px;color:#64748b;">\ud83d\udcc5 ' + esc(d.dueDate) + '</div>' : '')
          + '  </div>'
          + '  <div style="display:flex;gap:5px;flex-wrap:wrap;">'
          + (activeTab === 'open' ? '<button type="button" class="v55-btn v55-btn-pay" data-act="pay-item" data-id="' + esc(d.id) + '">\ud83d\udcb5 \u062f\u0641\u0639\u0629</button>' : '')
          + '    <button type="button" class="v55-btn v55-btn-edit" data-act="edit-item" data-id="' + esc(d.id) + '">\u270e \u062a\u0639\u062f\u064a\u0644</button>'
          + '    <button type="button" class="v55-btn v55-btn-del" data-act="del-item" data-id="' + esc(d.id) + '">\u062d\u0630\u0641</button>'
          + '  </div>'
          + '</div>';
      }).join('');

      var badgesHtml = activeTab === 'paid'
        ? '<span class="v55-b-paid">\u2705 \u0645\u0633\u062f\u0651\u062f</span>'
        : ((g.remUsd > 0 ? '<span class="v55-b-usd">' + fmtUsd(g.remUsd) + '</span>' : '')
          + (g.remLbp > 0 ? '<span class="v55-b-lbp">' + fmtLbp(g.remLbp) + '</span>' : ''));

      return ''
        + '<div class="v55-cust' + (activeTab === 'paid' ? ' paid-card' : '') + '">'
        + '  <div class="v55-cust-top">'
        + '    <div>'
        + '      <div style="font-weight:900;font-size:16px;color:#0f172a;">' + esc(g.name) + '</div>'
        + (g.phone ? '<div style="font-size:12px;color:#64748b;">' + esc(g.phone) + '</div>' : '')
        + '    </div>'
        + '    <div class="v55-cust-acts">'
        + badgesHtml
        + (activeTab === 'open' ? '<button type="button" class="v55-btn v55-btn-pay" data-act="pay-cust" data-g="' + gi + '">\ud83d\udcb5 \u062f\u0641\u0639\u0629</button>' : '')
        + '      <button type="button" class="v55-btn v55-btn-hist" data-act="hist-cust" data-g="' + gi + '">\ud83d\udcdc \u0627\u0644\u0633\u062c\u0644</button>'
        + waHtml
        + '    </div>'
        + '  </div>'
        + itemsHtml
        + '</div>';
    }).join('');

    cardsEl.onclick = function(ev){
      var btn = ev.target.closest('button[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var id = btn.getAttribute('data-id');
      if (act === 'del-item') {
        if (!confirm('\u062d\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u062f\u064a\u0646 \u0646\u0647\u0627\u0626\u064a\u0627\u064b\u061f')) return;
        apiReq('/api/admin/debts/' + encodeURIComponent(id), 'DELETE').then(reloadState).catch(function(e){ alert(e.message); });
      } else if (act === 'pay-item') {
        var d = (STATE.debts || []).find(function(x){ return x.id === id; });
        if (d) openPayModal({ mode: 'item', debt: d });
      } else if (act === 'edit-item') {
        var de = (STATE.debts || []).find(function(x){ return x.id === id; });
        if (de) openEditModal(de);
      } else if (act === 'pay-cust') {
        var g = filtered[Number(btn.getAttribute('data-g'))];
        if (g) openPayModal({ mode: 'cust', group: g });
      } else if (act === 'hist-cust') {
        var gh = filtered[Number(btn.getAttribute('data-g'))];
        if (gh) openHistModal(gh);
      }
    };
  }

  function closeModal() {
    var m = document.getElementById('v55ModalBg');
    if (m) m.remove();
  }

  function openPayModal(ctx) {
    closeModal();
    var isItem = ctx.mode === 'item';
    var defCur = isItem ? (isLbpDebt(ctx.debt) ? 'LBP' : 'USD') : (ctx.group.remLbp > 0 && ctx.group.remUsd === 0 ? 'LBP' : 'USD');
    var payCur = defCur;
    var title = isItem ? (ctx.debt.customerName + ' \u2014 ' + (ctx.debt.title || '\u062f\u064a\u0646')) : ctx.group.name;
    var remText = isItem
      ? fmtAmt(debtRem(ctx.debt), defCur)
      : ([ctx.group.remUsd > 0 ? fmtUsd(ctx.group.remUsd) : '', ctx.group.remLbp > 0 ? fmtLbp(ctx.group.remLbp) : ''].filter(Boolean).join('  +  '));

    var bg = document.createElement('div');
    bg.id = 'v55ModalBg';
    bg.className = 'v55-modal-bg';
    bg.innerHTML = ''
      + '<div class="v55-modal">'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">'
      + '    <strong style="font-size:16px;">\ud83d\udcb5 \u062a\u0633\u062c\u064a\u0644 \u062f\u0641\u0639\u0629 \u2014 ' + esc(title) + '</strong>'
      + '    <button type="button" id="v55MClose" style="border:none;background:none;font-size:20px;cursor:pointer;">\u00d7</button>'
      + '  </div>'
      + '  <div style="font-size:13px;color:#475569;margin-bottom:12px;">\u0627\u0644\u0645\u062a\u0628\u0642\u064a: <strong>' + esc(remText) + '</strong></div>'
      + '  <div class="v55-cur-tog" style="margin-bottom:10px;">'
      + '    <button type="button" id="v55PCurUsd" class="v55-cur-btn">$ \u062f\u0648\u0644\u0627\u0631</button>'
      + '    <button type="button" id="v55PCurLbp" class="v55-cur-btn">\u0644.\u0644 \u0644\u0628\u0646\u0627\u0646\u064a</button>'
      + '  </div>'
      + '  <div style="display:flex;flex-direction:column;gap:10px;">'
      + '    <input id="v55PAmt" type="text" inputmode="decimal" autocomplete="off" class="v55-in" placeholder="\u0645\u0628\u0644\u063a \u0627\u0644\u062f\u0641\u0639\u0629">'
      + '    <input id="v55PNote" class="v55-in" placeholder="\u0645\u0644\u0627\u062d\u0638\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)...">'
      + '    <button type="button" id="v55PSave" class="v55-btn-add" style="background:#15803d;">\u2705 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u062f\u0641\u0639\u0629</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(bg);

    function updPayCur() {
      document.getElementById('v55PCurUsd').className = 'v55-cur-btn' + (payCur === 'USD' ? ' active-usd' : '');
      document.getElementById('v55PCurLbp').className = 'v55-cur-btn' + (payCur === 'LBP' ? ' active-lbp' : '');
      var a = document.getElementById('v55PAmt');
      a.placeholder = payCur === 'LBP' ? '\u0627\u0644\u0645\u0628\u0644\u063a \u0628\u0627\u0644\u0644\u064a\u0631\u0629 (\u0644.\u0644)' : '\u0627\u0644\u0645\u0628\u0644\u063a \u0628\u0627\u0644\u062f\u0648\u0644\u0627\u0631 ($)';
    }
    updPayCur();
    document.getElementById('v55PCurUsd').onclick = function(){ payCur = 'USD'; updPayCur(); };
    document.getElementById('v55PCurLbp').onclick = function(){ payCur = 'LBP'; updPayCur(); };
    document.getElementById('v55MClose').onclick = closeModal;
    bg.onclick = function(e){ if (e.target === bg) closeModal(); };

    document.getElementById('v55PSave').onclick = function(){
      var amt = parseAmt(document.getElementById('v55PAmt').value);
      if (!(amt > 0)) { alert('\u0623\u062f\u062e\u0644 \u0645\u0628\u0644\u063a \u0627\u0644\u062f\u0641\u0639\u0629 \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645.'); return; }
      var note = (document.getElementById('v55PNote').value || '').trim();
      var rate = getRate();
      var saveBtn = document.getElementById('v55PSave');
      saveBtn.disabled = true;

      if (isItem) {
        apiReq('/api/admin/debts/' + encodeURIComponent(ctx.debt.id) + '/pay', 'POST', {
          amount: amt, currency: payCur, originalAmount: amt, lbpRate: rate, note: note
        }).then(function(){ closeModal(); return reloadState(); }).catch(function(e){ alert(e.message); saveBtn.disabled = false; });
      } else {
        var matching = ctx.group.items.filter(function(x){ return (payCur === 'LBP') === isLbpDebt(x.d); });
        var targets = (matching.length ? matching : ctx.group.items).slice().sort(function(a, b){ return a.ts - b.ts; });
        var remaining = amt;
        var chain = Promise.resolve();
        targets.forEach(function(x){
          chain = chain.then(function(){
            if (remaining <= 0.001) return;
            var d = x.d;
            var dRem = debtRem(d);
            var dIsLbp = isLbpDebt(d);
            var maxInPayCur = dRem;
            if (payCur === 'LBP' && !dIsLbp) maxInPayCur = Math.round(dRem * rate);
            else if (payCur === 'USD' && dIsLbp) maxInPayCur = Number((dRem / rate).toFixed(2));
            var chunk = Math.min(remaining, maxInPayCur);
            if (chunk <= 0) return;
            remaining -= chunk;
            var sendAmt = payCur === 'LBP' ? Math.round(chunk) : Number(chunk.toFixed(2));
            return apiReq('/api/admin/debts/' + encodeURIComponent(d.id) + '/pay', 'POST', {
              amount: sendAmt, currency: payCur, originalAmount: sendAmt, lbpRate: rate, note: note
            });
          });
        });
        chain.then(function(){ closeModal(); return reloadState(); }).catch(function(e){ alert(e.message); saveBtn.disabled = false; });
      }
    };
  }

  function openEditModal(d) {
    closeModal();
    var editCur = isLbpDebt(d) ? 'LBP' : 'USD';
    var bg = document.createElement('div');
    bg.id = 'v55ModalBg';
    bg.className = 'v55-modal-bg';
    bg.innerHTML = ''
      + '<div class="v55-modal">'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">'
      + '    <strong style="font-size:16px;">\u270e \u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u062f\u064a\u0646</strong>'
      + '    <button type="button" id="v55MClose" style="border:none;background:none;font-size:20px;cursor:pointer;">\u00d7</button>'
      + '  </div>'
      + '  <div class="v55-cur-tog" style="margin-bottom:10px;">'
      + '    <button type="button" id="v55ECurUsd" class="v55-cur-btn">$ \u062f\u0648\u0644\u0627\u0631</button>'
      + '    <button type="button" id="v55ECurLbp" class="v55-cur-btn">\u0644.\u0644 \u0644\u0628\u0646\u0627\u0646\u064a</button>'
      + '  </div>'
      + '  <div style="display:flex;flex-direction:column;gap:9px;">'
      + '    <input id="v55EName" class="v55-in" value="' + esc(d.customerName || '') + '" placeholder="\u0627\u0633\u0645 \u0627\u0644\u0632\u0628\u0648\u0646">'
      + '    <input id="v55EPhone" class="v55-in" value="' + esc(d.customerPhone || '') + '" placeholder="\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641">'
      + '    <label style="font-size:12px;display:flex;align-items:center;gap:6px;color:#334155;">'
      + '      <input type="checkbox" id="v55ESyncPh" checked> \u062a\u062d\u062f\u064a\u062b \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641 \u0644\u062c\u0645\u064a\u0639 \u062f\u064a\u0648\u0646 \u0647\u0630\u0627 \u0627\u0644\u0632\u0628\u0648\u0646'
      + '    </label>'
      + '    <input id="v55ETitle" class="v55-in" value="' + esc(d.title || '') + '" placeholder="\u0627\u0644\u0628\u064a\u0627\u0646">'
      + '    <input id="v55ENote" class="v55-in" value="' + esc(debtNotes(d)) + '" placeholder="\u0645\u0644\u0627\u062d\u0638\u0629">'
      + '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'
      + '      <div><div style="font-size:11px;color:#64748b;margin-bottom:3px;">\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</div><input id="v55ETotal" type="text" inputmode="decimal" autocomplete="off" class="v55-in" value="' + esc(debtTotal(d)) + '"></div>'
      + '      <div><div style="font-size:11px;color:#64748b;margin-bottom:3px;">\u0627\u0644\u0645\u062f\u0641\u0648\u0639</div><input id="v55EPaid" type="text" inputmode="decimal" autocomplete="off" class="v55-in" value="' + esc(debtPaid(d)) + '"></div>'
      + '    </div>'
      + '    <input id="v55EDue" type="date" class="v55-in" value="' + esc(d.dueDate || '') + '">'
      + '    <button type="button" id="v55ESave" class="v55-btn-add" style="background:#2563eb;">\ud83d\udcbe \u062d\u0641\u0638 \u0627\u0644\u062a\u0639\u062f\u064a\u0644\u0627\u062a</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(bg);

    function updECur() {
      document.getElementById('v55ECurUsd').className = 'v55-cur-btn' + (editCur === 'USD' ? ' active-usd' : '');
      document.getElementById('v55ECurLbp').className = 'v55-cur-btn' + (editCur === 'LBP' ? ' active-lbp' : '');
    }
    updECur();
    document.getElementById('v55ECurUsd').onclick = function(){ editCur = 'USD'; updECur(); };
    document.getElementById('v55ECurLbp').onclick = function(){ editCur = 'LBP'; updECur(); };
    document.getElementById('v55MClose').onclick = closeModal;
    bg.onclick = function(e){ if (e.target === bg) closeModal(); };

    document.getElementById('v55ESave').onclick = function(){
      var tot = parseAmt(document.getElementById('v55ETotal').value);
      var pd = parseAmt(document.getElementById('v55EPaid').value);
      if (!(tot > 0)) { alert('\u0623\u062f\u062e\u0644 \u0627\u0644\u0645\u0628\u0644\u063a \u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645.'); return; }
      if (pd > tot) pd = tot;
      var rate = getRate();
      var nt = (document.getElementById('v55ENote').value || '').trim();
      var payload = {
        customerName: (document.getElementById('v55EName').value || '').trim(),
        customerPhone: (document.getElementById('v55EPhone').value || '').trim(),
        applyPhoneToAll: !!document.getElementById('v55ESyncPh').checked,
        title: (document.getElementById('v55ETitle').value || '').trim(),
        notes: nt,
        note: nt,
        dueDate: (document.getElementById('v55EDue').value || '').trim(),
        currency: editCur,
        lbpRate: rate
      };
      if (editCur === 'LBP') {
        payload.totalLbp = Math.round(tot);
        payload.paidLbp = Math.round(pd);
        payload.totalAmount = Number((payload.totalLbp / rate).toFixed(2));
        payload.paidAmount = Number((payload.paidLbp / rate).toFixed(2));
      } else {
        payload.totalAmount = tot;
        payload.paidAmount = pd;
      }
      var btn = document.getElementById('v55ESave');
      btn.disabled = true;
      apiReq('/api/admin/debts/' + encodeURIComponent(d.id), 'PATCH', payload)
        .then(function(){ closeModal(); return reloadState(); })
        .then(refreshSavedDropdown)
        .catch(function(e){ alert(e.message || 'Error'); btn.disabled = false; });
    };
  }

  function openHistModal(g) {
    closeModal();
    var allForCust = (STATE.debts || []).filter(function(d){ return normAr(d.customerName) === g.key; });
    var logs = [];
    allForCust.forEach(function(d){
      (d.payments || []).forEach(function(p){
        logs.push({
          date: p.date || '',
          title: d.title || '\u062f\u064a\u0646',
          cur: p.currency || d.currency || 'USD',
          amt: p.originalAmount != null ? p.originalAmount : (p.amount != null ? p.amount : p.amountUsd),
          note: p.note || ''
        });
      });
    });
    logs.sort(function(a, b){ return String(b.date).localeCompare(String(a.date)); });

    var bg = document.createElement('div');
    bg.id = 'v55ModalBg';
    bg.className = 'v55-modal-bg';
    bg.innerHTML = ''
      + '<div class="v55-modal">'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
      + '    <strong style="font-size:16px;">\ud83d\udcdc \u0633\u062c\u0644 \u0627\u0644\u062f\u0641\u0639\u0627\u062a \u2014 ' + esc(g.name) + '</strong>'
      + '    <button type="button" id="v55MClose" style="border:none;background:none;font-size:20px;cursor:pointer;">\u00d7</button>'
      + '  </div>'
      + (logs.length ? logs.map(function(l){
          return '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:8px;">'
            + '<div style="display:flex;justify-content:space-between;font-weight:800;">'
            + '  <span>' + esc(l.title) + '</span>'
            + '  <span style="color:#15803d;">+ ' + fmtAmt(l.amt, l.cur) + '</span>'
            + '</div>'
            + '<div style="font-size:12px;color:#64748b;margin-top:2px;">' + esc(String(l.date).slice(0, 16).replace('T', ' ')) + (l.note ? ' \u2022 ' + esc(l.note) : '') + '</div>'
            + '</div>';
        }).join('') : '<div style="text-align:center;color:#64748b;padding:20px;">\u0644\u0627 \u062a\u0648\u062c\u062f \u062f\u0641\u0639\u0627\u062a \u0645\u0633\u062c\u0644\u0629 \u0628\u0639\u062f.</div>')
      + '</div>';
    document.body.appendChild(bg);
    document.getElementById('v55MClose').onclick = closeModal;
    bg.onclick = function(e){ if (e.target === bg) closeModal(); };
  }

  function findBuiltInDebtsCard() {
    var main = document.querySelector('main') || document.body;
    if (!main) return null;
    var els = main.querySelectorAll('section, div, h2, h3');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest && el.closest('#v36DebtsRoot')) continue;
      var t = (el.textContent || '');
      if (t.indexOf('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646 \u0648\u0627\u0644\u0639\u0631\u0627\u0628\u064a\u0646 \u0627\u0644\u0645\u0641\u062a\u0648\u062d\u0629') !== -1) {
        var cur = el;
        while (cur && cur.parentElement && cur.parentElement !== main) {
          cur = cur.parentElement;
        }
        return { main: main, card: cur };
      }
    }
    return null;
  }

  function mountIfActive(forceRefresh) {
    var existing = document.getElementById('v36DebtsRoot');
    if (existing) {
      if (forceRefresh && STATE) {
        refreshSavedDropdown();
        renderBodyOnly();
      }
      return;
    }
    var hit = findBuiltInDebtsCard();
    if (!hit) return;
    if (!STATE) {
      if (!loadingState) reloadState().catch(function(){});
      return;
    }
    injectStyles();
    if (hit.card && hit.card.id !== 'v36DebtsRoot') hit.card.style.display = 'none';
    updateSidebarBadge();
    var root = document.createElement('div');
    root.id = 'v36DebtsRoot';
    if (hit.card && hit.card.parentNode) {
      hit.card.parentNode.insertBefore(root, hit.card);
    } else {
      hit.main.appendChild(root);
    }
    buildShell(root);
  }

  document.addEventListener('click', function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest('button, a') : null;
    if (!el) return;
    var txt = (el.textContent || '').trim();
    if (txt.indexOf('\u0641\u062a\u062d \u0627\u0644\u062f\u0641\u062a\u0631') !== -1) {
      var navBtns = document.querySelectorAll('aside button, aside a, nav button, nav a, [data-tab], [data-view]');
      for (var i = 0; i < navBtns.length; i++) {
        if ((navBtns[i].textContent || '').indexOf('\u062f\u0641\u062a\u0631 \u0627\u0644\u062f\u064a\u0648\u0646') !== -1) {
          ev.preventDefault();
          ev.stopPropagation();
          navBtns[i].click();
          return;
        }
      }
    }
  }, true);

  var obsTimer = null;
  var obs = new MutationObserver(function(muts){
    for (var i = 0; i < muts.length; i++) {
      var t = muts[i].target;
      if (t && t.closest && (t.closest('#v36DebtsRoot') || t.closest('#v55ModalBg'))) continue;
      if (obsTimer) clearTimeout(obsTimer);
      obsTimer = setTimeout(function(){
        mountIfActive(false);
        patchOverviewDebts();
        updateSidebarBadge();
      }, 60);
      return;
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(function(){ mountIfActive(false); updateSidebarBadge(); }, 300);
})();

;(function(){
  if (window.__v55UshareLoaded) return;
  window.__v55UshareLoaded = true;

  var USHARE_RE = /ushare|u-share|1323|\u064a\u0648\u0634\u064a\u0631|\u062a\u0634\u0631\u064a\u062c|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627|\u062a\u0627\u062a\u0634|\u0628\u0627\u0642\u0629|\balfa\b|\btouch\b(?![\s-]*(?:screen|pad|bar|id))/i; var HARDWARE_RE = /laptop|\u0644\u0627\u0628\u062a\u0648\u0628|omen|thinkpad|latitude|macbook|pavilion|inspiron|vivobook|legion|rog|tuf|victus|ideapad|gaming|rtx|gtx|ryzen|core\s*i[3579]|ddr[45]|nvme|mouse|keyboard|\u0634\u0627\u0634\u0629|\u0633\u0645\u0627\u0639\u0629|\u0634\u0627\u062d\u0646/i;

  function getApiBase() {
    if (window.RINAWI_CONFIG && window.RINAWI_CONFIG.API_BASE) return window.RINAWI_CONFIG.API_BASE.replace(/\/+$/, '');
    return 'https://rinawi-kv.abdullahjaber1452003.workers.dev';
  }

  function getAuthHeaders() {
    var hdrs = { 'Content-Type': 'application/json' };
    var stores = [sessionStorage, localStorage];
    for (var s = 0; s < stores.length; s++) {
      try {
        var st = stores[s];
        for (var i = 0; i < st.length; i++) {
          var k = st.key(i);
          var lk = String(k || '').toLowerCase();
          var v = st.getItem(k);
          if (!v || v.length > 300) continue;
          if (lk.indexOf('token') !== -1 && !hdrs['Authorization']) {
            hdrs['Authorization'] = v.indexOf('Bearer ') === 0 ? v : ('Bearer ' + v);
          } else if (lk.indexOf('pin') !== -1 && v.length <= 24 && !hdrs['X-Admin-Pin']) {
            hdrs['X-Admin-Pin'] = v;
          }
        }
      } catch(e){}
    }
    try {
      var saved = sessionStorage.getItem('v55_auth_hdrs') || sessionStorage.getItem('v46_auth_hdrs') || sessionStorage.getItem('v45_auth_hdrs');
      if (saved) {
        var obj = JSON.parse(saved);
        Object.keys(obj || {}).forEach(function(k){ if (obj[k]) hdrs[k] = obj[k]; });
      }
    } catch(e){}
    return hdrs;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function findOrderCard(badgeEl) {
    var cur = badgeEl;
    for (var depth = 0; depth < 8 && cur && cur.parentElement; depth++) {
      cur = cur.parentElement;
      var t = cur.textContent || '';
      if ((t.match(/ORD-\d+/g) || []).length > 1) return null;
      if (t.indexOf('\u0648\u0627\u062a\u0633\u0627\u0628') !== -1 || t.indexOf('\u062d\u0630\u0641') !== -1) {
        return cur;
      }
    }
    return null;
  }

  function patchOrderCards() {
    var badges = document.querySelectorAll('span, div, strong, b');
    for (var i = 0; i < badges.length; i++) {
      var el = badges[i];
      if (el.children && el.children.length > 0) continue;
      var bt = (el.textContent || '').trim();
      if (bt.length > 20 || !/ORD-\d+/.test(bt)) continue;

      var card = findOrderCard(el);
      if (!card || card.getAttribute('data-v55-u')) continue;
      var txt = card.textContent || '';
      if (!USHARE_RE.test(txt)) continue; if (HARDWARE_RE.test(txt) && !/ushare|u-share|1323|\u064a\u0648\u0634\u064a\u0631|\u062a\u0634\u0631\u064a\u062c/i.test(txt)) continue;

      card.setAttribute('data-v55-u', '1');
      var ordId = bt.match(/ORD-\d+/)[0];
      var phM = txt.match(/\((\d{7,15})\)/);
      var custPhone = phM ? phM[1] : '';
      var storeKey = 'v55_1323_' + ordId;
      var saved = {};
      try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch(e){}

      var box = document.createElement('div');
      box.setAttribute('data-v55-box', '1');
      box.style.cssText = 'margin:10px 0;padding:10px 12px;background:#eff6ff;border:1px solid #93c5fd;border-radius:12px;direction:rtl;display:flex;flex-wrap:wrap;gap:8px;align-items:center;';
      box.innerHTML = ''
        + '<span style="font-weight:800;font-size:12px;color:#1e40af;">\ud83d\udce1 \u062a\u062d\u0648\u064a\u0644 1323 / \u064a\u0648\u0634\u064a\u0631:</span>'
        + '<input data-u="ph" value="' + esc(saved.phone || custPhone) + '" placeholder="\u0631\u0642\u0645 \u0627\u0644\u0632\u0628\u0648\u0646" style="width:130px;padding:6px 10px;border:1px solid #93c5fd;border-radius:8px;font-size:13px;background:#fff;">'
        + '<input data-u="code" value="' + esc(saved.code || '') + '" placeholder="\u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 / \u0627\u0644\u0643\u0648\u062f \u0639\u0644\u0649 1323..." style="flex:1;min-width:190px;padding:6px 10px;border:1px solid #93c5fd;border-radius:8px;font-size:13px;background:#fff;">'
        + '<button type="button" data-u="copy" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">\ud83d\udccb \u0646\u0633\u062e</button>'
        + '<a data-u="sms" href="sms:1323" style="background:#0f172a;color:#fff;text-decoration:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;">\ud83d\udcf1 SMS 1323</a>'
        + '<button type="button" data-u="notify" style="background:#ea580c;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">\ud83d\udd14 \u0625\u0631\u0633\u0627\u0644 \u0625\u0634\u0639\u0627\u0631 \u0644\u0644\u0632\u0628\u0648\u0646 (1323)</button><button type="button" data-u="copymsg" style="background:#0d9488;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">\ud83d\udccb \u0646\u0633\u062e \u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u0648\u0627\u062a\u0633\u0627\u0628</button><button type="button" data-u="wa" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">\ud83d\udcac \u0625\u0631\u0633\u0627\u0644 \u0631\u0627\u0628\u0637 1323 \u0648\u0627\u062a\u0633\u0627\u0628</button>'
        + '<button type="button" data-u="sub" style="background:#7c3aed;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">\ud83d\udce1 \u062d\u0641\u0638 \u0628\u0627\u0644\u0627\u0634\u062a\u0631\u0627\u0643\u0627\u062a</button>';

      card.appendChild(box);

      (function(b, sKey, oId, cPh, fullTxt){
        var phIn = b.querySelector('[data-u="ph"]');
        var cdIn = b.querySelector('[data-u="code"]');
        var smsA = b.querySelector('[data-u="sms"]');

        function sync() {
          try { localStorage.setItem(sKey, JSON.stringify({ phone: phIn.value.trim(), code: cdIn.value.trim() })); } catch(e){}
          var smsBody = cdIn.value.trim() || phIn.value.trim();
          smsA.href = 'sms:1323' + (smsBody ? ('?&body=' + encodeURIComponent(smsBody)) : '');
        }
        sync();
        phIn.oninput = sync;
        cdIn.oninput = sync;

        b.querySelector('[data-u="copy"]').onclick = function(){
          var v = cdIn.value.trim() || phIn.value.trim();
          if (!v) { alert('\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0623\u0648\u0644\u0627\u064b.'); return; }
          navigator.clipboard && navigator.clipboard.writeText(v);
          this.textContent = '\u2705 \u062a\u0645 \u0627\u0644\u0646\u0633\u062e';
          var self = this;
          setTimeout(function(){ self.textContent = '\ud83d\udccb \u0646\u0633\u062e'; }, 1400);
        };

                b.querySelector('[data-u="notify"]').onclick = function(){
          var btn = this;
          var codeVal = cdIn.value.trim();
          if (!codeVal) { alert('\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 / \u0627\u0644\u0643\u0648\u062f \u0623\u0648\u0644\u0627\u064b.'); return; }
          var planM = fullTxt.match(/([^\n]*?(?:ushare|\u064a\u0648\u0634\u064a\u0631|touch|\u062a\u0627\u062a\u0634|gb)[^\n]*)/i);
          var planName = planM ? planM[1].trim().slice(0, 60) : 'Ushare 1323';
          btn.disabled = true;
          function sendN(hdrs) {
            return fetch(getApiBase() + '/api/admin/ushare-notify', {
              method: 'POST',
              headers: hdrs,
              body: JSON.stringify({ orderId: oId, customerPhone: cPh || phIn.value.trim(), usharePhone: phIn.value.trim(), code: codeVal, plan: planName })
            }).then(function(r){ return r.json().then(function(j){ if (!r.ok) { var err = new Error(j && j.error ? j.error : ('HTTP ' + r.status)); err.status = r.status; throw err; } return j; }); });
          }
          var h = getAuthHeaders();
          sendN(h).catch(function(e){
            if (e && (e.status === 401 || String(e.message).indexOf('\u0631\u0645\u0632') !== -1)) {
              var pin = prompt('\u0623\u062f\u062e\u0644 \u0631\u0645\u0632 \u0627\u0644\u0625\u062f\u0627\u0631\u0629 (PIN):');
              if (!pin) throw e;
              h['X-Admin-Pin'] = pin.trim();
              try { sessionStorage.setItem('v55_auth_hdrs', JSON.stringify({ 'X-Admin-Pin': pin.trim() })); } catch(ex){}
              return sendN(h);
            }
            throw e;
          }).then(function(){
            btn.textContent = '\u2705 \u0648\u0635\u0644 \u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u0644\u0644\u0632\u0628\u0648\u0646';
            setTimeout(function(){ btn.disabled = false; btn.textContent = '\ud83d\udd14 \u0625\u0631\u0633\u0627\u0644 \u0625\u0634\u0639\u0627\u0631 \u0644\u0644\u0632\u0628\u0648\u0646 (1323)'; }, 2500);
          }).catch(function(e){
            alert(e.message || 'Error');
            btn.disabled = false;
          });
        };
                b.querySelector('[data-u="copymsg"]').onclick = function(){
          var codeVal = cdIn.value.trim();
          if (!codeVal) { alert('\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 / \u0627\u0644\u0643\u0648\u062f \u0623\u0648\u0644\u0627\u064b.'); return; }
          var link1323 = (window.location.origin + window.location.pathname.replace(/[^/]*$/, '')) + 'index.html?u1323=' + encodeURIComponent(codeVal);
          var msg = '\u0645\u0631\u062d\u0628\u0627\u060c \u0644\u062a\u0641\u0639\u064a\u0644 \u062e\u062f\u0645\u0629 \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (' + oId + '):\n'
            + '\ud83d\udce1 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0639\u0644\u0649 1323: ' + codeVal + '\n'
            + '\ud83d\udc47 \u0627\u0636\u063a\u0637 \u0647\u0627\u0644\u0631\u0627\u0628\u0637 \u0644\u064a\u0646\u0633\u062e \u0627\u0644\u0631\u0642\u0645 \u0648\u064a\u0641\u062a\u062d \u0631\u0633\u0627\u0644\u0629 1323 \u0641\u0648\u0631\u0627\u064b:\n'
            + link1323;
          navigator.clipboard && navigator.clipboard.writeText(msg);
          var self = this;
          self.textContent = '\u2705 \u062a\u0645 \u0646\u0633\u062e \u0627\u0644\u0631\u0633\u0627\u0644\u0629';
          setTimeout(function(){ self.textContent = '\ud83d\udccb \u0646\u0633\u062e \u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u0648\u0627\u062a\u0633\u0627\u0628'; }, 1600);
        };
        b.querySelector('[data-u="wa"]').onclick = function(){
          var codeVal = cdIn.value.trim();
          if (!codeVal) { alert('\u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 / \u0627\u0644\u0643\u0648\u062f \u0623\u0648\u0644\u0627\u064b.'); return; }
          var rawPh = (cPh || phIn.value || '').replace(/[^\d]/g, '');
          if (rawPh.length === 8 && rawPh[0] !== '0') rawPh = '961' + rawPh;
          else if (rawPh.length === 8 && rawPh[0] === '0') rawPh = '961' + rawPh.slice(1);
          var link1323 = (window.location.origin + window.location.pathname.replace(/[^/]*$/, '')) + 'index.html?u1323=' + encodeURIComponent(codeVal);
          var msg = '\u0645\u0631\u062d\u0628\u0627\u060c \u0644\u062a\u0641\u0639\u064a\u0644 \u062e\u062f\u0645\u0629 \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (' + oId + '):\n'
            + '\ud83d\udce1 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0639\u0644\u0649 1323: ' + codeVal + '\n'
            + '\ud83d\udc47 \u0627\u0636\u063a\u0637 \u0647\u0627\u0644\u0631\u0627\u0628\u0637 \u0644\u064a\u0646\u0633\u062e \u0627\u0644\u0631\u0642\u0645 \u0648\u064a\u0641\u062a\u062d \u0631\u0633\u0627\u0644\u0629 1323 \u0641\u0648\u0631\u0627\u064b:\n'
            + link1323;
          window.open('https://web.whatsapp.com/send?phone=' + rawPh + '&text=' + encodeURIComponent(msg), 'rinawi_wa_tab');
        };

        b.querySelector('[data-u="sub"]').onclick = function(){
          var btn = this;
          var targetPh = phIn.value.trim() || cPh;
          if (!targetPh) { alert('\u0623\u062f\u062e\u0644 \u0631\u0642\u0645 \u0627\u0644\u0632\u0628\u0648\u0646 \u0623\u0648\u0644\u0627\u064b.'); return; }
          btn.disabled = true;
          var now = new Date();
          var end = new Date(now.getTime() + 30 * 86400000);
          var planM = fullTxt.match(/([^\n]*?(?:ushare|\u064a\u0648\u0634\u064a\u0631|touch|\u062a\u0627\u062a\u0634|gb)[^\n]*)/i);
          var planName = planM ? planM[1].trim().slice(0, 60) : 'Ushare 1323';
          var priceM = fullTxt.replace(/\u0643\u0627\u0634 \u0628\u0627\u0643[^\n]*/g, '').match(/\$\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*\$/);
          var parsedPrice = priceM ? (Number(priceM[1] || priceM[2]) || 0) : 0;
          var payload = {
            customerPhone: targetPh,
            planName: planName,
            activationCode: cdIn.value.trim(),
            smsTo: '1323',
            durationDays: 30,
            price: parsedPrice,
            recordSale: false
          };
          function sendSub(hdrs) {
            return fetch(getApiBase() + '/api/admin/subscriptions', {
              method: 'POST',
              headers: hdrs,
              body: JSON.stringify(payload)
            }).then(function(r){ return r.json().then(function(j){ if (!r.ok) { var err = new Error(j && j.error ? j.error : ('HTTP ' + r.status)); err.status = r.status; throw err; } return j; }); });
          }
          var h = getAuthHeaders();
          sendSub(h).catch(function(e){
            if (e && (e.status === 401 || String(e.message).indexOf('\u0631\u0645\u0632') !== -1)) {
              var pin = prompt('\u0623\u062f\u062e\u0644 \u0631\u0645\u0632 \u0627\u0644\u0625\u062f\u0627\u0631\u0629 (PIN):');
              if (!pin) throw e;
              h['X-Admin-Pin'] = pin.trim();
              try { sessionStorage.setItem('v55_auth_hdrs', JSON.stringify({ 'X-Admin-Pin': pin.trim() })); } catch(ex){}
              return sendSub(h);
            }
            throw e;
          }).then(function(){
            btn.textContent = '\u2705 \u062a\u0645 \u0627\u0644\u062d\u0641\u0638';
          }).catch(function(e){
            alert(e.message || 'Error');
            btn.disabled = false;
          });
        };
      })(box, storeKey, ordId, custPhone, txt);
    }
  }

  var tmr = null;
  var mo = new MutationObserver(function(muts){
    for (var i = 0; i < muts.length; i++) {
      if (muts[i].target && muts[i].target.closest && muts[i].target.closest('[data-v55-box]')) continue;
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(patchOrderCards, 80);
      return;
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(patchOrderCards, 400);
})();
;(function(){if(window.__v57WaAuto)return;window.__v57WaAuto=true;function parseWa(u){try{var s=String(u||'');if(s.indexOf('whatsapp://')===0)s=s.replace('whatsapp://','https://wa-local/');var url=new URL(s,location.href),h=url.hostname.toLowerCase(),ph='',txt=url.searchParams.get('text')||'';if(h==='wa.me'){ph=url.pathname.replace(/[^\d]/g,'');}else if(h==='wa-local'||((h==='web.whatsapp.com'||h==='api.whatsapp.com')&&url.pathname.indexOf('/send')===0)){ph=(url.searchParams.get('phone')||'').replace(/[^\d]/g,'');}else{return null;}var q=[];if(ph)q.push('phone='+encodeURIComponent(ph));if(txt)q.push('text='+encodeURIComponent(txt));return{ph:ph,txt:txt,desktop:'whatsapp://send'+(q.length?('?'+q.join('&')):'')};}catch(e){return null;}}function showT(m,err){var el=document.createElement('div');el.style.cssText='position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:99999;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:800;color:#fff;box-shadow:0 10px 25px rgba(0,0,0,.2);background:'+(err?'#e11d48':'#059669');el.textContent=m;document.body.appendChild(el);setTimeout(function(){el.remove();},3500);}function getPin(){try{var s=sessionStorage.getItem('v55_auth_hdrs');if(s){var o=JSON.parse(s);if(o&&o['X-Admin-Pin'])return o['X-Admin-Pin'];}}catch(e){}for(var x=0;x<2;x++){var st=x?localStorage:sessionStorage;for(var i=0;i<st.length;i++){var k=st.key(i)||'';if(/pin/i.test(k)){var v=String(st.getItem(k)||'').trim();if(v.length>=4&&v.length<=24)return v;}}}return '';}function sendAuto(info){if(!info||!info.ph||!info.txt){if(info&&info.desktop)location.href=info.desktop;return;}var base=(window.RINAWI_CONFIG&&window.RINAWI_CONFIG.API_BASE?window.RINAWI_CONFIG.API_BASE:'https://rinawi-kv.abdullahjaber1452003.workers.dev').replace(/\/+$/,'');showT('\u23f3 \u062c\u0627\u0631\u064a \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0648\u0627\u062a\u0633\u0627\u0628 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b...',false);fetch(base+'/api/admin/wa-send',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Pin':getPin()},body:JSON.stringify({phone:info.ph,text:info.txt})}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.ok)throw new Error((j&&j.error)||('HTTP '+r.status));showT('\u2705 \u062a\u0645 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u0648\u0627\u062a\u0633\u0627\u0628 \u0644\u0644\u0632\u0628\u0648\u0646!',false);});}).catch(function(e){showT('\u26a0\ufe0f '+(e.message||'Error'),true);if(info.desktop&&!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent))location.href=info.desktop;});}var origOpen=window.open;window.open=function(u){var info=parseWa(u);if(info){sendAuto(info);return null;}return origOpen.apply(this,arguments);};document.addEventListener('click',function(ev){var a=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;if(!a)return;var info=parseWa(a.getAttribute('href'));if(!info)return;ev.preventDefault();ev.stopPropagation();sendAuto(info);},true);})();
;setInterval(function(){
  document.querySelectorAll('button').forEach(function(b){
    var tx = (b.textContent || '').trim();
    if (tx.indexOf('\u0625\u062e\u0641\u0627\u0621 \u0627\u0644\u062e\u062f\u0645\u0627\u062a') !== -1 || tx.indexOf('\u0639\u0631\u0636 \u0643\u0644 \u0627\u0644\u062e\u062f\u0645\u0627\u062a') !== -1 || tx.indexOf('\u0641\u062a\u062d \u0643\u0644 \u0627\u0644\u062e\u062f\u0645\u0627\u062a') !== -1) {
      if (!b.closest('.v55-card')) b.style.display = 'none';
    }
  });
}, 400);