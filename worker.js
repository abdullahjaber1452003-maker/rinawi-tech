/**
 * Rinawi Tech — Cloudflare Worker Backend (KV) v2
 * -----------------------------------------------
 * Bindings required in Cloudflare Dashboard -> Worker -> Settings:
 *   1) KV Namespace Binding: Variable name = RINAWI_KV
 *   2) Secret / Variable:    Variable name = ADMIN_PIN
 */

const DB_KEY = 'rinawi_db_v1';

const ALLOWED_ORIGINS = new Set([
  'https://rinawitech.com',
  'https://www.rinawitech.com',
]);

let __REQ_CORS = {
  'Access-Control-Allow-Origin': 'https://rinawitech.com',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Pin, X-Session-Token',
  'Vary': 'Origin',
  'X-Content-Type-Options': 'nosniff',
};

function getCorsHeaders(request) {
  const origin = String((request && request.headers && request.headers.get('Origin')) || '').trim();
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://rinawitech.com';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Pin, X-Session-Token',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...__REQ_CORS },
  });
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d]/g, '').trim();
}
function normalizeWaPhone(phone) { let p = normalizePhone(phone); if (p.length === 8) p = p[0] === '0' ? ('961' + p.slice(1)) : ('961' + p); return p; }
async function sendWaMessage(env, phone, text) { const token = String(env.WASENDER_TOKEN || '').trim(); const to = normalizeWaPhone(phone); const msg = String(text || '').trim(); if (!token) return { ok: false, error: 'WASENDER_TOKEN missing' }; if (!to || !msg) return { ok: false, error: 'Phone/text missing' }; const r = await fetch('https://wasenderapi.com/api/send-message', { method: 'POST', headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, text: msg }) }); const data = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, data }; }
function getSiteUrl(env, db) {
  const raw = String((db && db.settings && db.settings.siteUrl) || env.SITE_URL || 'https://rinawitech.com/').trim();
  return raw.endsWith('/') ? raw : (raw + '/');
}

async function sendLoyaltyWa(env, db, customer, title, amountSpent, creditAdded, isWelcome = false) {
  const ph = normalizePhone(customer && customer.phone);
  if (!ph || /^00\d{6}$/.test(ph)) return;
  const minRedeem = Number((db && db.settings && db.settings.loyalty && db.settings.loyalty.minRedeemUsd) ?? 5);
  const bal = Number((customer && customer.balance) || 0);
  const name = (customer && customer.name) || 'عميلنا العزيز';
  let msg = '';
  if (isWelcome) {
    msg = `مرحباً ${name}، أهلاً بك في برنامج ولاء Rinawi Tech!\n`
      + (bal > 0 ? `🎁 رصيد الكاش باك الحالي في بطاقتك: $${bal.toFixed(2)}\n` : '')
      + `عند وصول رصيدك إلى $${minRedeem} يمكنك استخدامه في الإكسسوارات والصيانة والأجهزة (باستثناء تشريجات الإنترنت).`;
  } else if (creditAdded > 0) {
    msg = `مرحباً ${name}، شكراً لتعاملك مع Rinawi Tech!\n`
      + (title ? `🧾 الخدمة/المنتج: ${title}\n` : '')
      + (amountSpent > 0 ? `💵 قيمة الفاتورة: $${Number(amountSpent).toFixed(2)}\n` : '')
      + `✨ كاش باك مضاف: +$${Number(creditAdded).toFixed(2)}\n`
      + `💳 رصيدك الحالي: $${bal.toFixed(2)}\n`
      + (bal >= minRedeem
          ? `🎉 رصيدك وصل للحد المطلوب ($${minRedeem}+)! يمكنك استخدامه الآن في الإكسسوارات والصيانة والأجهزة (باستثناء تشريجات الإنترنت).`
          : `📌 عند وصول رصيدك إلى $${minRedeem} يمكنك استخدامه في الإكسسوارات والصيانة والأجهزة (باستثناء تشريجات الإنترنت).`);
  } else if (amountSpent > 0) {
    msg = `مرحباً ${name}، شكراً لتعاملك مع Rinawi Tech!\n`
      + (title ? `🧾 الخدمة/المنتج: ${title}\n` : '')
      + `💵 قيمة الفاتورة: $${Number(amountSpent).toFixed(2)}\n`
      + `💳 رصيدك الحالي: $${bal.toFixed(2)}`;
  }
  if (msg) {
    if (!customer.pin) {
      msg += `\n📲 فعّل حسابك على موقعنا لمتابعة رصيدك واستخدام الكاش باك (متاح عند $${minRedeem}+ في الإكسسوارات والصيانة والأجهزة، باستثناء الإنترنت):\n${getSiteUrl(env, db)}`;
    }
    await sendWaMessage(env, ph, msg);
  }
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

async function runSubRenewalReminders(env, db, force = false) {
  const today = todayISO();
  const siteUrl = getSiteUrl(env, db);
  const shopName = (db && db.settings && db.settings.shopName) || 'Rinawi Tech';
  let sentCount = 0;
  let eligibleCount = 0;
  let dirty = false;
  for (const s of (db.subscriptions || [])) {
    if (s.status === 'cancelled' || s.status === 'inactive') continue;
    const ts = Number(s.expiresAtTs) || (s.expiresAt ? new Date(s.expiresAt + 'T23:59:59').getTime() : 0);
    if (!ts || Number.isNaN(ts)) continue;
    const daysLeft = Math.ceil((ts - Date.now()) / 86400000);
    if (daysLeft < 0 || daysLeft > 2) continue;
    eligibleCount++;
    if (!force && s.lastReminderDate === today) continue;
    const whenTxt = daysLeft === 0 ? 'اليوم' : daysLeft === 1 ? 'غداً' : 'غداً';
    const custName = s.customerName || 'عميلنا العزيز';
    const waMsg = `مرحباً ${custName}، نذكّرك من ${shopName} أن اشتراكك في (${s.planName}) سينتهي ${whenTxt} بتاريخ ${s.expiresAt}.\nلتأكيد التجديد لشهر جديد، أرسل "نعم" أو اطلب التجديد مباشرة عبر موقعنا:\n${siteUrl}`;
    if (s.customerPhone && !/^00\d{6}$/.test(s.customerPhone)) {
      try { await sendWaMessage(env, s.customerPhone, waMsg); } catch {}
    }
    pushNotification(
      db,
      s.customerPhone,
      `⏳ تذكير تجديد اليوشير (${whenTxt})`,
      `اشتراكك في ${s.planName} ينتهي بتاريخ ${s.expiresAt}. اضغط للتأكيد والتجديد لشهر جديد.`,
      'promo',
      siteUrl
    );
    s.lastReminderDate = today;
    sentCount++;
    dirty = true;
  }
  if (!force && db.settings && db.settings.lastSubReminderDate !== today) {
    db.settings.lastSubReminderDate = today;
    dirty = true;
  }
  if (dirty) await saveDB(env, db);
  return { sentCount, eligibleCount };
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

const DEFAULT_LOYALTY = {
  cashbackPercent: 3,
  minRedeemUsd: 10,
  welcomeGiftUsd: 1,
  referralBonusUsd: 2,
};

const DEFAULT_TIERS = [
  { id: 'bronze', name: 'برونزي', icon: '🥉', minSpent: 0, bonusPercent: 0 },
  { id: 'silver', name: 'فضي', icon: '🥈', minSpent: 100, bonusPercent: 0.5 },
  { id: 'gold', name: 'ذهبي', icon: '🥇', minSpent: 300, bonusPercent: 1.0 },
  { id: 'platinum', name: 'بلاتيني VIP', icon: '💎', minSpent: 700, bonusPercent: 1.5 },
];

const DEFAULT_STORE_CATS = ['موبايلات جديدة', 'مستعملة نظيفة', 'إكسسوارات', 'تشريجات إنترنت', 'صيانة وشاشات'];
const DEFAULT_REPAIR_CATS = ['شاشات', 'بطاريات', 'شحن ومداخل', 'سوفتوير', 'لابتوب', 'أخرى'];

function createInitialDB() {
  return {
    settings: {
      shopName: 'Rinawi Tech',
      whatsappNumber: '96171906604',
      whishNumber: '76426252',
      loyalty: { ...DEFAULT_LOYALTY },
      banner: {
        active: true,
        text: '🔥 عرض اليوم من Rinawi Tech: تبديل بطارية آيفون أصلية مع فحص مجاني + كاش باك فوري!',
        theme: 'violet',
      },
    },
    customers: [],
    products: [
      {
        id: 'PRD-1',
        name: 'iPhone 15 Pro 256GB — جديد مختوم',
        category: 'موبايلات جديدة',
        price: 940,
        oldPrice: 980,
        specs: 'جديد مختوم مع كفالة رسمية',
        status: 'متوفر',
        cashback: 15,
        featured: true,
        image: 'assets/phones.jpg',
      },
      {
        id: 'PRD-2',
        name: 'iPhone 13 Pro 128GB (بطارية 91%)',
        category: 'مستعملة نظيفة',
        price: 465,
        oldPrice: 0,
        specs: 'نظافة وكالة • مفحوص بالكامل',
        status: 'متوفر',
        cashback: 8,
        featured: false,
        image: 'assets/phones.jpg',
      },
      {
        id: 'PRD-3',
        name: 'طقم شاحن سريع GaN 65W + كابل USB-C',
        category: 'إكسسوارات',
        price: 28,
        oldPrice: 35,
        specs: 'شحن سريع آمن للابتوب والموبايل',
        status: 'متوفر',
        cashback: 1.5,
        featured: false,
        image: 'assets/accessories.jpg',
      },
      {
        id: 'PRD-4',
        name: 'تبديل شاشة OLED أصلية مع تركيب',
        category: 'صيانة وشاشات',
        price: 95,
        oldPrice: 0,
        specs: 'تركيب فوري مع كفالة 3 أشهر',
        status: 'متوفر',
        cashback: 3,
        featured: false,
        image: 'assets/repair.jpg',
      },
    ],
    repairs: [],
    warranties: [],
    transactions: [],
    redeemRequests: [],
    sales: [],
    notifications: [],
    orders: [],
  };
}

function ensureSettingsDefaults(db) {
  if (!db.settings) db.settings = createInitialDB().settings;
  if (!db.settings.loyalty) db.settings.loyalty = { ...DEFAULT_LOYALTY };
  db.settings.loyalty = {
    cashbackPercent: Number(db.settings.loyalty.cashbackPercent ?? DEFAULT_LOYALTY.cashbackPercent),
    minRedeemUsd: Number(db.settings.loyalty.minRedeemUsd ?? DEFAULT_LOYALTY.minRedeemUsd),
    welcomeGiftUsd: Number(db.settings.loyalty.welcomeGiftUsd ?? DEFAULT_LOYALTY.welcomeGiftUsd),
    referralBonusUsd: Number(db.settings.loyalty.referralBonusUsd ?? DEFAULT_LOYALTY.referralBonusUsd),
  };
  if (!db.settings.banner) db.settings.banner = createInitialDB().settings.banner;
  if (!db.settings.whishNumber) db.settings.whishNumber = '76426252';
  if (!db.settings.shopName) db.settings.shopName = 'Rinawi Tech';
  if (!db.settings.shopTagline) db.settings.shopTagline = 'موبايلات • صيانة • كارت الولاء';
  if (!db.settings.cardTitle) db.settings.cardTitle = 'Rinawi Tech VIP';
  if (!db.settings.cardTheme) db.settings.cardTheme = 'blue';
  if (!db.settings.ui) db.settings.ui = {};
  db.settings.ui = {
    productLayout: db.settings.ui.productLayout || 'design3',
    accentTheme: db.settings.ui.accentTheme || 'blue',
    cardSize: db.settings.ui.cardSize || 'compact',
    orderBtnText: String(db.settings.ui.orderBtnText || 'اطلب الآن').trim(),
    heroNoticeText: String(db.settings.ui.heroNoticeText || '').trim(),
    showTopRepair: db.settings.ui.showTopRepair !== false,
    showRechargeStrip: db.settings.ui.showRechargeStrip !== false,
    hideRechargeFromMainGrid: Boolean(db.settings.ui.hideRechargeFromMainGrid),
    showFlashDeals: db.settings.ui.showFlashDeals !== false,
    showSearchBar: db.settings.ui.showSearchBar !== false,
    showCashbackBadge: db.settings.ui.showCashbackBadge !== false,
        showDeviceAdvisor: db.settings.ui.showDeviceAdvisor !== false,
    showAddToCart: db.settings.ui.showAddToCart !== false,
    showOldPrice: db.settings.ui.showOldPrice !== false,
    showStatusBadge: db.settings.ui.showStatusBadge !== false,
    showWhishBtn: db.settings.ui.showWhishBtn !== false,
    showReferralBtn: db.settings.ui.showReferralBtn !== false,
    customLinks: Array.isArray(db.settings.ui.customLinks) ? db.settings.ui.customLinks : [],
  };
  if (!Array.isArray(db.settings.tiers) || !db.settings.tiers.length) db.settings.tiers = JSON.parse(JSON.stringify(DEFAULT_TIERS));
  if (!Array.isArray(db.settings.storeCategories) || !db.settings.storeCategories.length) db.settings.storeCategories = [...DEFAULT_STORE_CATS];
  if (!Array.isArray(db.settings.repairCategories) || !db.settings.repairCategories.length) db.settings.repairCategories = [...DEFAULT_REPAIR_CATS];
  if (!Array.isArray(db.customers)) db.customers = [];
  if (!Array.isArray(db.products)) db.products = [];
  if (!Array.isArray(db.repairs)) db.repairs = [];
  if (!Array.isArray(db.warranties)) db.warranties = [];
  if (!Array.isArray(db.transactions)) db.transactions = [];
  if (!Array.isArray(db.redeemRequests)) db.redeemRequests = [];
  if (!Array.isArray(db.sales)) db.sales = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];
  if (!Array.isArray(db.orders)) db.orders = [];
  if (!Array.isArray(db.subscriptions)) db.subscriptions = [];
  if (!Array.isArray(db.expenses)) db.expenses = [];
  if (!Array.isArray(db.debts)) db.debts = [];
  if (!Array.isArray(db.reviews)) db.reviews = [];
  if (!Array.isArray(db.gallery)) db.gallery = [];
  if (!Array.isArray(db.bundles)) db.bundles = [];
  if (!db.settings.stamps || typeof db.settings.stamps !== 'object') {
    db.settings.stamps = { enabled: true, target: 5, rewardText: 'سكرين حماية مجاني أو خصم $3' };
  }
  if (!db.settings.stamps.rewardText || /[ØÙ]/.test(db.settings.stamps.rewardText)) {
    db.settings.stamps.rewardText = 'سكرين حماية مجاني أو خصم $3';
  }
  if (!db.settings.location || typeof db.settings.location !== 'object') {
    db.settings.location = { enabled: false, lat: '', lng: '', radiusMeters: 500, mapsUrl: '', welcomeMsg: '📍 أنت قريب من Rinawi Tech! تفضّل بزيارتنا واستفد من رصيدك وعروض اليوم.' };
  }
  if (!db.settings.location.welcomeMsg || /[ØÙ]/.test(db.settings.location.welcomeMsg)) {
    db.settings.location.welcomeMsg = '📍 أنت قريب من Rinawi Tech! تفضّل بزيارتنا واستفد من رصيدك وعروض اليوم.';
  }
  if (!db.settings.subCategories || typeof db.settings.subCategories !== 'object') db.settings.subCategories = {};
  if (!Array.isArray(db.settings.staffPins)) db.settings.staffPins = [];
  if (!db.settings.lbpRate || Number(db.settings.lbpRate) <= 0) db.settings.lbpRate = 90000;
  if (!db.settings.delivery || typeof db.settings.delivery !== 'object') {
    db.settings.delivery = {
      enabled: true,
      shopLat: '',
      shopLng: '',
      zones: [
        { id: 'walk', label: '\u0642\u0631\u064a\u0628 \u062c\u062f\u0627\u064b (0\u2013500\u0645)', maxKm: 0.5, feeUsd: 1, costUsd: 0.5 },
        { id: 'near', label: '\u0642\u0631\u064a\u0628 (500\u0645\u20135\u0643\u0645)', maxKm: 5, feeUsd: 2, costUsd: 1.5 },
        { id: 'mid', label: '\u0645\u062a\u0648\u0633\u0637 (5\u201315 \u0643\u0645)', maxKm: 15, feeUsd: 3, costUsd: 2.5 },
        { id: 'far', label: '\u0628\u0639\u064a\u062f (+15 \u0643\u0645)', maxKm: 999, feeUsd: 5, costUsd: 4 }
      ]
    };
  } else if (Array.isArray(db.settings.delivery.zones) && !db.settings.delivery.zones.some(z => z.id === 'walk') && db.settings.delivery.zones.length === 3 && db.settings.delivery.zones[0]?.id === 'near' && !db.settings.delivery.shopLat) {
    db.settings.delivery.zones.unshift({ id: 'walk', label: '\u0642\u0631\u064a\u0628 \u062c\u062f\u0627\u064b (0\u2013500\u0645)', maxKm: 0.5, feeUsd: 1, costUsd: 0.5 });
    db.settings.delivery.zones[1].label = '\u0642\u0631\u064a\u0628 (500\u0645\u20135\u0643\u0645)';
  }
  return db;
}

async function loadDB(env) {
  const raw = await env.RINAWI_KV.get(DB_KEY);
  if (!raw) {
    const fresh = createInitialDB();
    await env.RINAWI_KV.put(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
  try {
    return ensureSettingsDefaults(JSON.parse(raw));
  } catch {
    return createInitialDB();
  }
}

async function saveDB(env, db) {
  await env.RINAWI_KV.put(DB_KEY, JSON.stringify(db));
}

function getAdminAuth(request, env, db = null) {
  const expected = String(env.ADMIN_PIN || '').trim();
  const provided = String(request.headers.get('X-Admin-Pin') || '').trim();
  if (!provided) return null;
  if (expected && provided === expected) return { role: 'owner', name: 'المدير' };
  if (db && Array.isArray(db.settings?.staffPins)) {
    const st = db.settings.staffPins.find(s => s.active !== false && String(s.pin || '').trim() === provided);
    if (st) return { role: 'staff', name: st.name || 'كاشير', id: st.id };
  }
  return null;
}

function sanitizeProductsForClient(products) {
  return (products || []).map(p => ({
    id: p.id,
    name: p.name,
    category: p.category,
    subCategory: String(p.subCategory || '').trim(),
    useCases: Array.isArray(p.useCases) ? p.useCases.map(u => String(u || '').trim()).filter(Boolean) : [],
    price: Number(p.price) || 0,
    oldPrice: Number(p.oldPrice) || 0,
    specs: p.specs || '',
    status: p.status || 'متوفر',
    cashback: Number(p.cashback) || 0,
    featured: Boolean(p.featured),
    image: p.image || 'assets/phones.jpg',
    variants: Array.isArray(p.variants) ? p.variants.map(v => ({
      label: String(v.label || '').trim(),
      price: Number(v.price) || 0,
      oldPrice: Number(v.oldPrice) || 0,
    })).filter(v => v.label && v.price > 0) : [],
  }));
}

function pushNotification(db, target, title, body, kind = 'info', url = '') {
  /* __v84DedupNotif */
  {
    db.notifications = db.notifications || [];
    const _v84Cutoff = Date.now() - 12 * 3600 * 1000;
    if (db.notifications.some(n => n.target === target && n.title === title && n.body === body && new Date(n.createdAt || 0).getTime() > _v84Cutoff)) return;
  }
  /* __v83DedupNotif */
  db.notifications = db.notifications || [];
  const _cutoff = Date.now() - 12 * 3600 * 1000;
  if (db.notifications.some(n => n.target === target && n.title === title && n.body === body && new Date(n.createdAt || 0).getTime() > _cutoff)) return;
  db.notifications.unshift({
    id: 'NTF-' + Date.now() + '-' + Math.floor(Math.random() * 999),
    target: target || 'ALL',
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    kind,
    url: url ? String(url).trim() : '',
    createdAt: new Date().toISOString(),
  });
  db.notifications = db.notifications.slice(0, 120);
}

function computeCustomerTier(db, phone) {
  const tiers = (Array.isArray(db.settings?.tiers) && db.settings.tiers.length ? db.settings.tiers : DEFAULT_TIERS)
    .slice()
    .sort((a, b) => (Number(a.minSpent) || 0) - (Number(b.minSpent) || 0));
  const totalSpent = Number((db.transactions || [])
    .filter(t => t.customerPhone === phone)
    .reduce((s, t) => s + (Number(t.invoiceAmount) || 0), 0)
    .toFixed(2));
  const basePct = Number(db.settings?.loyalty?.cashbackPercent ?? 3);

  let tierIdx = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (totalSpent >= (Number(tiers[i].minSpent) || 0)) tierIdx = i;
  }
  const cur = tiers[tierIdx] || DEFAULT_TIERS[0];
  const next = tiers[tierIdx + 1] || null;
  const effectivePercent = Number((basePct + cur.bonusPercent).toFixed(2));
  const remainingToNext = next ? Math.max(0, Number((next.minSpent - totalSpent).toFixed(2))) : 0;
  const progressPct = next
    ? Math.min(100, Math.round(((totalSpent - cur.minSpent) / Math.max(1, next.minSpent - cur.minSpent)) * 100))
    : 100;

  return {
    id: cur.id,
    name: cur.name,
    icon: cur.icon,
    bonusPercent: cur.bonusPercent,
    effectivePercent,
    totalSpent,
    nextTierName: next ? next.name : null,
    nextTierIcon: next ? next.icon : null,
    nextTierMin: next ? next.minSpent : null,
    nextTierBonus: next ? next.bonusPercent : null,
    remainingToNext,
    progressPct,
  };
}

function sanitizeCustomerForClient(c, db = null, includePrivate = false) {
  const baseObj = {
    id: c.id,
    name: c.name,
    phone: c.phone,
    balance: Number(c.balance) || 0,
    referralCode: c.referralCode,
    joinedAt: c.joinedAt,
    hasPin: Boolean(c.pin),
    stamps: Math.max(0, Number(c.stamps) || 0),
    birthday: String(c.birthday || ''),
    pendingUshare: c.pendingUshare || null,
    tier: db ? computeCustomerTier(db, c.phone) : null,
  };
  if (includePrivate) {
    baseObj.notes = String(c.notes || '');
    baseObj.tags = Array.isArray(c.tags) ? c.tags : [];
  }
  return baseObj;
}

function buildCustomerBundle(db, customer) {
  return {
    settings: db.settings,
    products: sanitizeProductsForClient(db.products),
    customer: sanitizeCustomerForClient(customer, db),
    repairs: db.repairs.filter(r => r.customerPhone === customer.phone),
    warranties: db.warranties.filter(w => w.customerPhone === customer.phone),
    transactions: db.transactions.filter(t => t.customerPhone === customer.phone),
    pendingRedeemRequests: db.redeemRequests.filter(r => r.customerPhone === customer.phone && r.status === 'pending'),
    notifications: db.notifications.filter(n => n.target === 'ALL' || n.target === customer.phone).slice(0, 25),
    orders: db.orders.filter(o => o.customerPhone === customer.phone).slice(0, 20),
    subscriptions: db.subscriptions
      .filter(s => s.customerPhone === customer.phone)
      .map(s => ({ id: s.id, planName: s.planName, price: s.price, activationCode: s.activationCode, smsTo: s.smsTo || '1323', startDate: s.startDate, expiresAt: s.expiresAt, status: s.status || 'active', expiresAtTs: s.expiresAtTs || null, durationDays: s.durationDays || 30 }))
      .slice(0, 10),
  };
}

// ===== v150: Debt line-items, payment allocation & profit ledger helpers =====
function _v150Num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function _v150NormItems(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.forEach((it, idx) => {
    if (!it) return;
    const qty = Math.max(1, Math.round(_v150Num(it.qty) || 1));
    const price = Math.max(0, _v150Num(it.price ?? it.unitPrice ?? it.salePrice));
    const costPrice = Math.max(0, _v150Num(it.costPrice ?? it.cost ?? it.unitCost));
    const total = Number((price * qty).toFixed(2));
    const paid = Math.max(0, Math.min(total, _v150Num(it.paidAmount ?? it.paid)));
    const name = String(it.name || it.title || '').trim();
    if (!name && !total) return;
    out.push({
      id: String(it.id || ('ITM-' + Date.now() + '-' + idx)),
      productId: String(it.productId || ''),
      name: name || 'بند',
      category: String(it.category || ''),
      qty,
      price: Number(price.toFixed(2)),
      costPrice: Number(costPrice.toFixed(2)),
      total,
      paidAmount: Number(paid.toFixed(2)),
    });
  });
  return out;
}
function _v150ItemsTotal(items) { return Number((items || []).reduce((s, i) => s + _v150Num(i.total), 0).toFixed(2)); }
function _v150ItemsPaid(items) { return Number((items || []).reduce((s, i) => s + _v150Num(i.paidAmount), 0).toFixed(2)); }
function _v150AllocPaid(items, amountUsd, allocations) {
  const list = items || [];
  const budget = Math.max(0, _v150Num(amountUsd));
  let used = 0;
  if (Array.isArray(allocations) && allocations.length) {
    allocations.forEach(a => {
      const idx = Number(a && (a.index ?? a.idx));
      const it = list[idx];
      if (!it) return;
      const rem = Math.max(0, _v150Num(it.total) - _v150Num(it.paidAmount));
      const avail = Math.max(0, budget - used);
      const amt = Math.min(rem, Math.max(0, _v150Num(a.amountUsd ?? a.amount)), avail);
      if (amt <= 0) return;
      it.paidAmount = Number((_v150Num(it.paidAmount) + amt).toFixed(2));
      used = Number((used + amt).toFixed(2));
    });
  }
  let left = Number(Math.max(0, budget - used).toFixed(2));
  if (left > 0.001) {
    for (const it of list) {
      if (left <= 0.001) break;
      const rem = Math.max(0, _v150Num(it.total) - _v150Num(it.paidAmount));
      const amt = Math.min(rem, left);
      if (amt <= 0) continue;
      it.paidAmount = Number((_v150Num(it.paidAmount) + amt).toFixed(2));
      left = Number((left - amt).toFixed(2));
    }
  }
  return Number(left.toFixed(2));
}
function _v150FindProduct(db, item) {
  const prods = (db && db.products) || [];
  if (!item) return null;
  if (item.productId) {
    const p = prods.find(x => String(x.id) === String(item.productId));
    if (p) return p;
  }
  const nm = String(item.name || '').trim().toLowerCase();
  if (!nm) return null;
  const exact = prods.find(p => String(p.name || '').trim().toLowerCase() === nm);
  if (exact) return exact;
  if (nm.length < 3) return null;
  return prods.find(p => {
    const pn = String(p.name || '').trim().toLowerCase();
    return pn.length >= 3 && (nm.indexOf(pn) !== -1 || pn.indexOf(nm) !== -1);
  }) || null;
}
function _v150RecordDebtSales(db, rec, items) {
  if (!db || !rec) return;
  db.sales = db.sales || [];
  const arr = items || [];
  if (!arr.length) return;
  const saleDate = String(rec.createdAt || new Date().toISOString()).slice(0, 10);
  arr.forEach((it, idx) => {
    const totalSale = _v150Num(it.total);
    if (totalSale <= 0) return;
    const qty = Math.max(1, _v150Num(it.qty) || 1);
    const unitCost = _v150Num(it.costPrice);
    const totalCost = Number((unitCost * qty).toFixed(2));
    db.sales.unshift({
      id: 'SAL-' + Date.now() + '-' + idx + '-' + Math.floor(10 + Math.random() * 89),
      productId: it.productId || '',
      name: it.name || rec.title || 'دين',
      category: it.category || 'ديون',
      qty,
      unitPrice: _v150Num(it.price),
      unitCost,
      totalSale,
      totalCost,
      profit: Number((totalSale - totalCost).toFixed(2)),
      customerPhone: rec.customerPhone || '',
      customerName: rec.customerName || '',
      date: saleDate,
      source: 'debt',
      debtId: rec.id,
    });
  });
}
function _v150DropDebtSales(db, debtId) {
  if (!db || !debtId) return;
  db.sales = (db.sales || []).filter(s => String(s.debtId || '') !== String(debtId));
}

export default {
  async fetch(request, env) {
    __REQ_CORS = getCorsHeaders(request);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: __REQ_CORS });
    }

    if (!env.RINAWI_KV) {
      return json({ error: 'RINAWI_KV binding is missing in Cloudflare Worker settings' }, 500);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // 1) Public catalog, settings & global alerts (for guest browsing)
// === V52_CUST_USHARE_START ===
if (path === '/api/customer/ushare-done' && request.method === 'POST') {
  const body = await request.json().catch(() => ({}));
  const ph = normalizePhone(body.phone || '');
  const db = await loadDB(env);
  const cust = (db.customers || []).find(c => c.phone === ph);
  if (cust) {
    delete cust.pendingUshare;
    await saveDB(env, db);
  }
  return json({ ok: true });
}
// === V52_CUST_USHARE_END ===
      if (request.method === 'GET' && path === '/api/public') {
        const db = await loadDB(env);
        return json({
          ok: true,
          settings: db.settings,
          products: sanitizeProductsForClient(db.products),
          notifications: db.notifications.filter(n => n.target === 'ALL').slice(0, 15),
          reviews: db.reviews.filter(r => r.approved).slice(0, 20),
          gallery: db.gallery.slice(0, 15),
          bundles: db.bundles.filter(b => b.active !== false).slice(0, 12),
        });
      }

      // 2) Customer login / registration
      if (request.method === 'POST' && path === '/api/customer/auth') {
        const body = await request.json().catch(() => ({}));
        const phone = normalizePhone(body.phone);
        const pin = String(body.pin || '').trim();
        const name = String(body.name || '').trim();

        if (phone.length < 6) return json({ error: 'يرجى إدخال رقم هاتف صحيح' }, 400);
        if (pin.length < 4) return json({ error: 'يرجى إدخال رمز سري من 4 أرقام على الأقل' }, 400);

        const db = await loadDB(env);
        let customer = db.customers.find(c => c.phone === phone);

        if (customer) {
          if (!customer.pin) customer.pin = pin;
          else if (customer.pin !== pin) return json({ error: 'الرمز السري غير صحيح لهذا الرقم' }, 401);
          if (!customer.sessionToken) customer.sessionToken = randomToken();
          await saveDB(env, db);
          return json({ ok: true, sessionToken: customer.sessionToken, ...buildCustomerBundle(db, customer) });
        }

        const welcome = Math.max(0, Number(db.settings.loyalty.welcomeGiftUsd) || 0);
        if (!name) {
          return json({
            needName: true,
            message: welcome > 0
              ? `رقم جديد! أدخل اسمك لتفعيل كارتك واستلام هدية $${welcome}`
              : 'رقم جديد! أدخل اسمك لتفعيل كارت Rinawi Tech',
          }, 200);
        }

        customer = {
          id: 'CUST-' + Math.floor(1000 + Math.random() * 9000),
          name,
          phone,
          pin,
          balance: welcome,
          referralCode: 'RTP-' + phone.slice(-4) + Math.floor(10 + Math.random() * 89),
          joinedAt: todayISO(),
          sessionToken: randomToken(),
        };
        db.customers.unshift(customer);
        if (welcome > 0) {
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: phone,
            type: 'earn',
            title: 'هدية ترحيب بانضمامك إلى Rinawi Tech',
            invoiceAmount: 0,
            creditDelta: welcome,
            date: todayISO(),
          });
        }
        await saveDB(env, db);
        return json({ ok: true, isNew: true, sessionToken: customer.sessionToken, ...buildCustomerBundle(db, customer) });
      }

      // 3) Persistent customer session sync
      if (request.method === 'GET' && path === '/api/customer/me') {
        const token = String(request.headers.get('X-Session-Token') || '').trim();
        const phone = normalizePhone(url.searchParams.get('phone'));
        if (!token || !phone) return json({ error: 'جلسة الدخول مفقودة' }, 401);
        const db = await loadDB(env);
        const customer = db.customers.find(c => c.phone === phone && c.sessionToken === token);
        if (!customer) return json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً' }, 401);
        return json({ ok: true, ...buildCustomerBundle(db, customer) });
      }

      // 4) Customer approves or rejects a pending redeem request
      if (request.method === 'POST' && path.startsWith('/api/customer/redeem-requests/') && path.endsWith('/respond')) {
        const token = String(request.headers.get('X-Session-Token') || '').trim();
        const body = await request.json().catch(() => ({}));
        const phone = normalizePhone(body.phone);
        const action = body.action === 'approve' ? 'approve' : 'reject';
        const reqId = decodeURIComponent(path.replace('/api/customer/redeem-requests/', '').replace('/respond', ''));

        if (!token || !phone) return json({ error: 'جلسة الدخول مفقودة' }, 401);
        const db = await loadDB(env);
        const customer = db.customers.find(c => c.phone === phone && c.sessionToken === token);
        if (!customer) return json({ error: 'انتهت صلاحية الجلسة' }, 401);

        const reqItem = db.redeemRequests.find(r => r.id === reqId && r.customerPhone === phone);
        if (!reqItem) return json({ error: 'الطلب غير موجود' }, 404);
        if (reqItem.status !== 'pending') return json({ error: 'تم الرد على هذا الطلب مسبقاً' }, 409);

        if (action === 'approve') {
          const amt = Number(reqItem.amount) || 0;
          if (amt <= 0 || amt > Number(customer.balance)) {
            reqItem.status = 'rejected';
            await saveDB(env, db);
            return json({ error: 'الرصيد الحالي غير كافٍ لإتمام الخصم' }, 400);
          }
          customer.balance = Number((Number(customer.balance) - amt).toFixed(2));
          reqItem.status = 'approved';
          reqItem.respondedAt = new Date().toISOString();
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: phone,
            type: 'redeem',
            title: reqItem.title || 'استخدام رصيد كارت الولاء (بموافقة الزبون)',
            invoiceAmount: 0,
            creditDelta: -amt,
            date: todayISO(),
          });
        } else {
          reqItem.status = 'rejected';
          reqItem.respondedAt = new Date().toISOString();
        }

        await saveDB(env, db);
        return json({ ok: true, action, ...buildCustomerBundle(db, customer) });
      }

      // 5) Customer places an order (alerts Admin Dashboard immediately!)
      if (request.method === 'POST' && path === '/api/customer/orders') {
        const token = String(request.headers.get('X-Session-Token') || '').trim();
        const body = await request.json().catch(() => ({}));
        const phone = normalizePhone(body.phone);
        const rawItems = Array.isArray(body.items) ? body.items : [];

        if (!token || !phone) return json({ error: 'جلسة الدخول مفقودة' }, 401);
        const db = await loadDB(env);
        const customer = db.customers.find(c => c.phone === phone && c.sessionToken === token);
        if (!customer) return json({ error: 'انتهت صلاحية الجلسة' }, 401);
        if (!rawItems.length) return json({ error: 'لا توجد منتجات في الطلب' }, 400);

        const items = rawItems.map(it => {
          const prod = db.products.find(p => p.id === it.id);
          const qty = Math.max(1, Number(it.qty) || 1);
          const price = prod ? (Number(prod.price) || 0) : (Number(it.price) || 0);
          const costPrice = prod ? (Number(prod.costPrice) || 0) : 0;
          const cashback = prod ? (Number(prod.cashback) || 0) : (Number(it.cashback) || 0);
          return {
            productId: prod ? prod.id : String(it.id || ''),
            name: prod ? prod.name : String(it.name || 'منتج'),
            category: prod ? prod.category : String(it.category || 'أخرى'),
            qty,
            price,
            costPrice,
            cashback,
          };
        });

        const deliv = body.delivery && body.delivery.mode === 'delivery' ? body.delivery : null;
        const deliveryFee = deliv ? Math.max(0, Number(deliv.feeUsd) || 0) : 0;
        const deliveryCost = deliv ? Math.max(0, Number(deliv.costUsd) || 0) : 0;
        const subtotal = Number(items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
        const total = Number((subtotal + deliveryFee).toFixed(2));
        const totalCashback = Number(items.reduce((s, i) => s + i.cashback * i.qty, 0).toFixed(2));

        const reqUseBal = Math.max(0, Number(Number(body.useBalanceAmount || 0).toFixed(2)));
        const availBal = Math.max(0, Number(customer.balance) || 0);
        const isAccItem = (i) => {
          const cat = String(i?.category || '').trim();
          const txt = String(i?.name || '');
          if (cat === '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a') return false;
          if (!cat && /^(alfa|touch|ushare|\u0623\u0644\u0641\u0627|\u062a\u0627\u062a\u0634|\u064a\u0648\u0634\u064a\u0631)/i.test(txt)) return false;
          return true;
        };
        const accessoriesTotal = Number(items.filter(isAccItem).reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
        const paidFromBalance = accessoriesTotal > 0 ? Math.min(reqUseBal, availBal, accessoriesTotal) : 0;
        const cashDue = Math.max(0, Number((total - paidFromBalance).toFixed(2)));

        const orderId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);

        if (paidFromBalance > 0) {
          customer.balance = Number((availBal - paidFromBalance).toFixed(2));
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: customer.phone,
            type: 'redeem',
            title: `دفع من رصيد البطاقة لطلب #${orderId}`,
            invoiceAmount: total,
            creditDelta: -paidFromBalance,
            date: todayISO(),
          });
        }

        const order = {
          id: orderId,
          customerPhone: customer.phone,
          customerName: customer.name,
          items,
          subtotal,
          deliveryFee,
          deliveryCost,
          delivery: deliv ? {
            mode: 'delivery',
            zoneId: String(deliv.zoneId || ''),
            zoneLabel: String(deliv.zoneLabel || ''),
            distanceKm: deliv.distanceKm !== undefined && deliv.distanceKm !== null ? Number(deliv.distanceKm) : null,
            feeUsd: deliveryFee,
            costUsd: deliveryCost,
            address: String(deliv.address || '').trim(),
          } : { mode: 'pickup', feeUsd: 0, costUsd: 0 },
          total,
          paidFromBalance,
          cashDue,
          totalCashback,
          status: 'new', // new | processing | completed | cancelled
          recordedSale: false,
          createdAt: new Date().toISOString(),
        };
        db.orders.unshift(order);
        db.orders = db.orders.slice(0, 100);
        await saveDB(env, db);
        try { await sendWaMessage(env, customer.phone, `مرحباً ${customer.name}، استلمنا طلبك #${order.id} في Rinawi Tech بقيمة $${order.total} وسنباشر بمراجعته قريباً!`); } catch {}
        return json({ ok: true, order, ...buildCustomerBundle(db, customer) });
      }

      // 6) Customer submits a review
      if (request.method === 'POST' && path === '/api/customer/reviews') {
        const body = await request.json().catch(() => ({}));
        const name = String(body.customerName || '').trim();
        const phone = normalizePhone(body.phone);
        const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
        const comment = String(body.comment || '').trim();
        if (!name) return json({ error: 'يرجى كتابة اسمك' }, 400);
        const db = await loadDB(env);
        const rev = { id: 'REV-' + Date.now(), customerName: name, customerPhone: phone, rating, comment, approved: false, createdAt: todayISO() };
        db.reviews.unshift(rev);
        db.reviews = db.reviews.slice(0, 120);
        await saveDB(env, db);
        return json({ ok: true, review: rev });
      }

      // 7) Customer updates birthday
      if (request.method === 'PATCH' && path === '/api/customer/profile') {
        const token = String(request.headers.get('X-Session-Token') || '').trim();
        const body = await request.json().catch(() => ({}));
        const phone = normalizePhone(body.phone);
        if (!token || !phone) return json({ error: '\u062c\u0644\u0633\u0629 \u0627\u0644\u062f\u062e\u0648\u0644 \u0645\u0641\u0642\u0648\u062f\u0629' }, 401);
        const db = await loadDB(env);
        const customer = db.customers.find(c => c.phone === phone && c.sessionToken === token);
        if (!customer) return json({ error: '\u0627\u0646\u062a\u0647\u062a \u0635\u0644\u0627\u062d\u064a\u0629 \u0627\u0644\u062c\u0644\u0633\u0629' }, 401);
        if (body.birthday !== undefined) customer.birthday = String(body.birthday || '').slice(0, 10);
        await saveDB(env, db);
        return json({ ok: true, ...buildCustomerBundle(db, customer) });
      }

      // ================= ADMIN ENDPOINTS =================
      if (path.startsWith('/api/admin')) {
        const clientIp = String(request.headers.get('CF-Connecting-IP') || 'unknown').replace(/[^a-zA-Z0-9.:_-]/g, '');
        const rlKey = 'rl_admin_' + clientIp;
        let rlCount = 0;
        try { rlCount = Number(await env.RINAWI_KV.get(rlKey) || 0); } catch {}
        if (rlCount >= 10) {
          return json({ error: '\u062a\u0645 \u062d\u0638\u0631 \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0627\u062a \u0645\u0624\u0642\u062a\u0627\u064b \u0644\u0643\u062b\u0631\u0629 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u062e\u0627\u0637\u0626\u0629 \u2014 \u0627\u0646\u062a\u0638\u0631 15 \u062f\u0642\u064a\u0642\u0629' }, 429);
        }
        const dbAuth = await loadDB(env);
        const auth = getAdminAuth(request, env, dbAuth);
        if (!auth) {
          try { await env.RINAWI_KV.put(rlKey, String(rlCount + 1), { expirationTtl: 900 }); } catch {}
          return json({ error: '\u0631\u0645\u0632 \u0627\u0644\u0625\u062f\u0627\u0631\u0629 \u063a\u064a\u0631 \u0635\u062d\u064a\u062d' }, 401);
        }
        if (rlCount > 0) {
          try { await env.RINAWI_KV.delete(rlKey); } catch {}
        }
        if (request.method === 'POST' && path === '/api/admin/wa-send') { const body = await request.json().catch(() => ({})); const res = await sendWaMessage(env, body.phone, body.text); if (!res.ok) return json({ ok: false, error: (res.data && res.data.message) || res.error || ('HTTP ' + res.status) }, res.status || 400); return json({ ok: true, result: res.data }); }
        if (request.method === 'POST' && path === '/api/admin/verify') {
          return json({ ok: true, role: auth.role, staffName: auth.name });
        }
        if (auth.role === 'staff' && (request.method === 'DELETE' || path === '/api/admin/settings' || path.startsWith('/api/admin/expenses'))) {
          return json({ error: '\u0635\u0644\u0627\u062d\u064a\u0629 \u0627\u0644\u0643\u0627\u0634\u064a\u0631 \u0644\u0627 \u062a\u0633\u0645\u062d \u0628\u0647\u0630\u0627 \u0627\u0644\u0625\u062c\u0631\u0627\u0621' }, 403);
        }

        if (request.method === 'GET' && path === '/api/admin/ping') {
          const db = await loadDB(env);
          if (db.settings && db.settings.lastSubReminderDate !== todayISO()) {
            try { await runSubRenewalReminders(env, db, false); } catch {}
          }
          const newOrders = db.orders.filter(o => o.status === 'new');
          const pendingRedeems = db.redeemRequests.filter(r => r.status === 'pending');
          return json({
            ok: true,
            newOrdersCount: newOrders.length,
            latestOrder: newOrders[0] ? { id: newOrders[0].id, customerName: newOrders[0].customerName, total: newOrders[0].total } : null,
            pendingRedeemCount: pendingRedeems.length,
            totalOrders: db.orders.length,
          });
        }

        const db = await loadDB(env);

        if (request.method === 'GET' && path === '/api/admin/state') {
          return json({
            settings: db.settings,
            customers: db.customers.map(c => sanitizeCustomerForClient(c, db, true)),
            products: db.products,
            repairs: db.repairs,
            warranties: db.warranties,
            transactions: db.transactions,
            redeemRequests: db.redeemRequests.slice(0, 30),
            sales: auth.role === 'staff' ? [] : db.sales,
            notifications: db.notifications.slice(0, 40),
            orders: db.orders.slice(0, 60),
            subscriptions: db.subscriptions,
            expenses: auth.role === 'staff' ? [] : db.expenses.slice(0, 200),
            debts: db.debts.slice(0, 200),
            reviews: db.reviews.slice(0, 60),
            gallery: db.gallery.slice(0, 30),
            bundles: db.bundles.slice(0, 30),
            role: auth.role,
            staffName: auth.name,
          });
        }

        // Update settings (Banner, WhatsApp, Loyalty & Cashback Rules)
        if (request.method === 'PUT' && path === '/api/admin/settings') {
          const body = await request.json().catch(() => ({}));
          if (body.debtSettledTemplate !== undefined) db.settings.debtSettledTemplate = String(body.debtSettledTemplate);
          if (body.debtPartialTemplate !== undefined) db.settings.debtPartialTemplate = String(body.debtPartialTemplate);
          if (body.debtWaEnabled !== undefined) db.settings.debtWaEnabled = Boolean(body.debtWaEnabled);
          if (body.whishNumber !== undefined) {
            db.settings.whishNumber = normalizePhone(body.whishNumber) || '76426252';
          }
          if (body.whatsappNumber !== undefined) {
            db.settings.whatsappNumber = normalizePhone(body.whatsappNumber) || '96171906604';
          }
          if (body.banner) {
            const prevBannerText = String(db.settings.banner?.text || '').trim();
            const prevBannerActive = Boolean(db.settings.banner?.active);
            db.settings.banner = {
              active: Boolean(body.banner.active),
              text: String(body.banner.text || '').trim(),
              theme: String(body.banner.theme || 'violet'),
            };
            if (db.settings.banner.active && db.settings.banner.text && (db.settings.banner.text !== prevBannerText || !prevBannerActive)) {
              pushNotification(db, 'ALL', '🔥 عرض جديد من Rinawi Tech!', db.settings.banner.text, 'promo');
            }
          }
          if (body.loyalty) {
            db.settings.loyalty = {
              cashbackPercent: Math.max(0, Math.min(50, Number(body.loyalty.cashbackPercent) || 0)),
              minRedeemUsd: Math.max(0, Number(body.loyalty.minRedeemUsd) || 0),
              welcomeGiftUsd: Math.max(0, Number(body.loyalty.welcomeGiftUsd) || 0),
              referralBonusUsd: Math.max(0, Number(body.loyalty.referralBonusUsd) || 0),
            };
          }
          if (body.shopName !== undefined && String(body.shopName).trim()) db.settings.shopName = String(body.shopName).trim();
          if (body.shopTagline !== undefined) db.settings.shopTagline = String(body.shopTagline).trim();
          if (body.siteUrl !== undefined) db.settings.siteUrl = String(body.siteUrl || '').trim();
          if (body.cardTitle !== undefined && String(body.cardTitle).trim()) db.settings.cardTitle = String(body.cardTitle).trim();
          if (body.cardTheme !== undefined) db.settings.cardTheme = String(body.cardTheme).trim() || 'blue';
          if (body.ui && typeof body.ui === 'object') {
            const cur = db.settings.ui || {};
            db.settings.ui = {
              productLayout: ['design3', 'grid', 'list'].includes(body.ui.productLayout) ? body.ui.productLayout : (cur.productLayout || 'design3'),
              accentTheme: ['blue', 'navy', 'violet', 'emerald', 'dark'].includes(body.ui.accentTheme) ? body.ui.accentTheme : (cur.accentTheme || 'blue'),
              cardSize: ['compact', 'large'].includes(body.ui.cardSize) ? body.ui.cardSize : (cur.cardSize || 'compact'),
              orderBtnText: body.ui.orderBtnText !== undefined ? (String(body.ui.orderBtnText).trim() || 'اطلب الآن') : (cur.orderBtnText || 'اطلب الآن'),
              heroNoticeText: body.ui.heroNoticeText !== undefined ? String(body.ui.heroNoticeText).trim() : (cur.heroNoticeText || ''),
              showTopRepair: body.ui.showTopRepair !== undefined ? Boolean(body.ui.showTopRepair) : (cur.showTopRepair !== false),
              showRechargeStrip: body.ui.showRechargeStrip !== undefined ? Boolean(body.ui.showRechargeStrip) : (cur.showRechargeStrip !== false),
              hideRechargeFromMainGrid: body.ui.hideRechargeFromMainGrid !== undefined ? Boolean(body.ui.hideRechargeFromMainGrid) : Boolean(cur.hideRechargeFromMainGrid),
              showFlashDeals: body.ui.showFlashDeals !== undefined ? Boolean(body.ui.showFlashDeals) : (cur.showFlashDeals !== false),
              showSearchBar: body.ui.showSearchBar !== undefined ? Boolean(body.ui.showSearchBar) : (cur.showSearchBar !== false),
              showCashbackBadge: body.ui.showCashbackBadge !== undefined ? Boolean(body.ui.showCashbackBadge) : (cur.showCashbackBadge !== false),
        showDeviceAdvisor: body.ui.showDeviceAdvisor !== undefined ? Boolean(body.ui.showDeviceAdvisor) : (cur.showDeviceAdvisor !== false),
              showAddToCart: body.ui.showAddToCart !== undefined ? Boolean(body.ui.showAddToCart) : (cur.showAddToCart !== false),
              showOldPrice: body.ui.showOldPrice !== undefined ? Boolean(body.ui.showOldPrice) : (cur.showOldPrice !== false),
              showStatusBadge: body.ui.showStatusBadge !== undefined ? Boolean(body.ui.showStatusBadge) : (cur.showStatusBadge !== false),
              showWhishBtn: body.ui.showWhishBtn !== undefined ? Boolean(body.ui.showWhishBtn) : (cur.showWhishBtn !== false),
              showReferralBtn: body.ui.showReferralBtn !== undefined ? Boolean(body.ui.showReferralBtn) : (cur.showReferralBtn !== false),
              customLinks: Array.isArray(body.ui.customLinks)
                ? body.ui.customLinks.slice(0, 12).map((lk, idx) => ({
                    id: String(lk.id || ('LK-' + Date.now() + '-' + idx)),
                    icon: String(lk.icon || '⭐').trim(),
                    label: String(lk.label || '').trim(),
                    type: lk.type === 'url' ? 'url' : 'whatsapp',
                    value: String(lk.value || '').trim(),
                  })).filter(lk => lk.label && lk.value)
                : (Array.isArray(cur.customLinks) ? cur.customLinks : []),
            };
          }
          if (Array.isArray(body.tiers) && body.tiers.length) {
            db.settings.tiers = body.tiers.map((t, i) => ({
              id: String(t.id || ('tier_' + i)),
              name: String(t.name || '').trim() || ('مستوى ' + (i + 1)),
              icon: String(t.icon || '⭐').trim(),
              minSpent: Math.max(0, Number(t.minSpent) || 0),
              bonusPercent: Math.max(0, Math.min(50, Number(t.bonusPercent) || 0)),
            }));
          }
          if (Array.isArray(body.storeCategories) && body.storeCategories.length) {
            db.settings.storeCategories = body.storeCategories.map(s => String(s || '').trim()).filter(Boolean);
          }
          if (Array.isArray(body.repairCategories) && body.repairCategories.length) {
            db.settings.repairCategories = body.repairCategories.map(s => String(s || '').trim()).filter(Boolean);
          }
          if (body.subCategories && typeof body.subCategories === 'object') {
            const cleanSubs = {};
            Object.keys(body.subCategories).forEach(k => {
              const key = String(k || '').trim();
              const arr = Array.isArray(body.subCategories[k]) ? body.subCategories[k].map(x => String(x || '').trim()).filter(Boolean) : [];
              if (key && arr.length) cleanSubs[key] = arr;
            });
            db.settings.subCategories = cleanSubs;
          }
          if (body.stamps && typeof body.stamps === 'object') {
            db.settings.stamps = {
              enabled: body.stamps.enabled !== false,
              target: Math.max(2, Math.min(20, Number(body.stamps.target) || 5)),
              rewardText: String(body.stamps.rewardText || 'سكرين حماية مجاني أو خصم $3').trim(),
            };
          }
          if (body.location && typeof body.location === 'object') {
            db.settings.location = {
              enabled: Boolean(body.location.enabled),
              lat: String(body.location.lat || '').trim(),
              lng: String(body.location.lng || '').trim(),
              radiusMeters: Math.max(50, Math.min(5000, Number(body.location.radiusMeters) || 500)),
              mapsUrl: String(body.location.mapsUrl || '').trim(),
              welcomeMsg: String(body.location.welcomeMsg || '📍 أنت قريب من Rinawi Tech! تفضّل بزيارتنا واستفد من رصيدك وعروض اليوم.').trim(),
            };
          }
          if (Array.isArray(body.staffPins)) {
            db.settings.staffPins = body.staffPins.slice(0, 15).map((s, idx) => ({
              id: String(s.id || ('STF-' + Date.now() + '-' + idx)),
              name: String(s.name || '').trim(),
              pin: String(s.pin || '').trim(),
              active: s.active !== false,
            })).filter(s => s.name && s.pin.length >= 4);
          }
          if (body.lbpRate !== undefined && Number(body.lbpRate) > 0) {
            db.settings.lbpRate = Math.round(Number(body.lbpRate));
          }
          if (body.delivery && typeof body.delivery === 'object') {
            db.settings.delivery = {
              enabled: body.delivery.enabled !== false,
              shopLat: String(body.delivery.shopLat || '').trim(),
              shopLng: String(body.delivery.shopLng || '').trim(),
              zones: Array.isArray(body.delivery.zones) && body.delivery.zones.length
                ? body.delivery.zones.slice(0, 8).map((z, i) => ({
                    id: String(z.id || ('z' + i)),
                    label: String(z.label || ('منطقة ' + (i + 1))).trim(),
                    maxKm: Math.max(0.1, Number(z.maxKm) || 999),
                    feeUsd: Math.max(0, Number(z.feeUsd) || 0),
                    costUsd: Math.max(0, Number(z.costUsd) || 0),
                  }))
                : (db.settings.delivery?.zones || []),
            };
          }
          await saveDB(env, db);
          return json({ ok: true, settings: db.settings });
        }

        // Customers: Add (phone is optional; temporary 00xxxxxx assigned if omitted so it can be added later)
        if (request.method === 'POST' && path === '/api/admin/customers') {
          const body = await request.json().catch(() => ({}));
          const name = String(body.name || '').trim();
          let phone = normalizePhone(body.phone);
          if (!name) return json({ error: 'يرجى إدخال اسم الزبون' }, 400);
          if (phone && phone.length < 6) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
          if (!phone) phone = '00' + String(Date.now()).slice(-6);
          if (db.customers.some(c => c.phone === phone)) return json({ error: 'هذا الرقم مسجل مسبقاً' }, 409);

          const welcome = Math.max(0, Number(db.settings.loyalty.welcomeGiftUsd) || 0);
          const customer = {
            id: 'CUST-' + Math.floor(1000 + Math.random() * 9000),
            name,
            phone,
            pin: '',
            balance: welcome,
            referralCode: 'RTP-' + phone.slice(-4) + Math.floor(10 + Math.random() * 89),
            joinedAt: todayISO(),
            sessionToken: randomToken(),
          };
          db.customers.unshift(customer);
          if (welcome > 0) {
            db.transactions.unshift({
              id: 'TX-' + Date.now(),
              customerPhone: phone,
              type: 'earn',
              title: 'هدية ترحيب بانضمامك إلى Rinawi Tech',
              invoiceAmount: 0,
              creditDelta: welcome,
              date: todayISO(),
            });
          }
          await saveDB(env, db);
          try { await sendLoyaltyWa(env, db, customer, '', 0, welcome, true); } catch {}
          return json({ ok: true, customer: sanitizeCustomerForClient(customer) });
        }

        // Customers: Edit / Update Phone / Reset PIN / Delete
        if (path.startsWith('/api/admin/customers/')) {
          const phone = normalizePhone(decodeURIComponent(path.replace('/api/admin/customers/', '')));
          const cust = db.customers.find(c => c.phone === phone);
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);

          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            if (body.name !== undefined && String(body.name).trim()) cust.name = String(body.name).trim();
            if (body.newPhone !== undefined) {
              const np = normalizePhone(body.newPhone);
              if (np && np !== cust.phone) {
                if (np.length < 6) return json({ error: 'رقم الهاتف الجديد غير صحيح' }, 400);
                if (db.customers.some(c => c.phone === np && c.id !== cust.id)) return json({ error: 'هذا الرقم مسجل لزبون آخر' }, 409);
                const oldPh = cust.phone;
                cust.phone = np;
                (db.transactions || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.repairs || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.warranties || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.orders || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.debts || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.subscriptions || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.redeemRequests || []).forEach(x => { if (x.customerPhone === oldPh) x.customerPhone = np; });
                (db.notifications || []).forEach(x => { if (x.target === oldPh) x.target = np; });
              }
            }
            if (body.notes !== undefined) cust.notes = String(body.notes || '').trim();
            if (Array.isArray(body.tags)) cust.tags = body.tags.map(t => String(t || '').trim()).filter(Boolean).slice(0, 10);
            if (body.resetPin) {
              cust.pin = '';
              cust.sessionToken = randomToken();
            }
            if (body.bonusDelta !== undefined && Number(body.bonusDelta) !== 0) {
              const delta = Number(Number(body.bonusDelta).toFixed(2));
              const bTitle = String(body.bonusTitle || (delta >= 0 ? 'مكافأة إضافية من المحل' : 'تعديل رصيد'));
              cust.balance = Math.max(0, Number(((Number(cust.balance) || 0) + delta).toFixed(2)));
              db.transactions.unshift({
                id: 'TX-' + Date.now(),
                customerPhone: cust.phone,
                type: delta >= 0 ? 'earn' : 'redeem',
                title: bTitle,
                invoiceAmount: 0,
                creditDelta: delta,
                date: todayISO(),
              });
              pushNotification(
                db,
                cust.phone,
                delta >= 0 ? '🎁 مكافأة جديدة على بطاقتك!' : 'تحديث رصيد بطاقتك',
                `${bTitle}: ${delta >= 0 ? '+' : '-'}$${Math.abs(delta).toFixed(2)} — رصيدك الآن $${cust.balance.toFixed(2)}`,
                'cashback'
              );
            }
            await saveDB(env, db);
            if (body.bonusDelta !== undefined && Number(body.bonusDelta) > 0) {
              try { await sendLoyaltyWa(env, db, cust, String(body.bonusTitle || 'مكافأة إضافية من المحل'), 0, Number(Number(body.bonusDelta).toFixed(2)), false); } catch {}
            }
            return json({ ok: true, customer: sanitizeCustomerForClient(cust) });
          }

          if (request.method === 'DELETE') {
            db.customers = db.customers.filter(c => c.phone !== phone);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Invoices: Record & auto-calc cashback (supports instant new customer creation with optional phone)
        if (request.method === 'POST' && path === '/api/admin/invoices') {
          const body = await request.json().catch(() => ({}));
          let phone = normalizePhone(body.phone);
          const amount = Number(body.amount) || 0;
          const mode = body.mode === 'fixed' ? 'fixed' : 'percent';
          let cust = phone ? db.customers.find(c => c.phone === phone) : null;
          if (!cust && body.createNewCustomer) {
            const newName = String(body.newCustomerName || '').trim();
            if (!newName) return json({ error: 'يرجى إدخال اسم الزبون الجديد' }, 400);
            if (phone && phone.length < 6) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
            if (!phone) phone = '00' + String(Date.now()).slice(-6);
            const welcome = Math.max(0, Number(db.settings.loyalty.welcomeGiftUsd) || 0);
            cust = {
              id: 'CUST-' + Math.floor(1000 + Math.random() * 9000),
              name: newName,
              phone,
              pin: '',
              balance: welcome,
              referralCode: 'RTP-' + phone.slice(-4) + Math.floor(10 + Math.random() * 89),
              joinedAt: todayISO(),
              sessionToken: randomToken(),
            };
            db.customers.unshift(cust);
            if (welcome > 0) {
              db.transactions.unshift({
                id: 'TX-' + (Date.now() - 2),
                customerPhone: phone,
                type: 'earn',
                title: 'هدية ترحيب بانضمامك إلى Rinawi Tech',
                invoiceAmount: 0,
                creditDelta: welcome,
                date: todayISO(),
              });
            }
          }
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);
          const tierInfo = computeCustomerTier(db, cust.phone);
          const basePctInput = body.percent !== undefined ? Number(body.percent) : Number(db.settings.loyalty.cashbackPercent);
          const customPercent = Number((basePctInput + (body.includeTierBonus === false ? 0 : (tierInfo.bonusPercent || 0))).toFixed(2));
          const fixedCredit = Number(body.fixedCredit) || 0;
          phone = cust.phone;

          const deductFromCard = Math.max(0, Number(Number(body.deductFromCard || 0).toFixed(2)));
          if (deductFromCard > Number(cust.balance || 0)) {
            return json({ error: 'مبلغ الخصم من البطاقة أكبر من الرصيد المتاح للزبون' }, 400);
          }

          const netCash = Math.max(0, Number((amount - deductFromCard).toFixed(2)));
          const credit = mode === 'fixed'
            ? Math.max(0, Number(fixedCredit.toFixed(2)))
            : Math.max(0, Number(((netCash * (Math.max(0, customPercent) / 100))).toFixed(2)));

          // v150: normalize invoice line items and resolve cost from products when missing
          const _invItems = _v150NormItems(body.items).map(it => {
            if (!(_v150Num(it.costPrice) > 0)) {
              const _p = _v150FindProduct(db, it);
              if (_p && _v150Num(_p.costPrice) > 0) it.costPrice = Number(_v150Num(_p.costPrice).toFixed(2));
            }
            return it;
          });

          const baseTitle = String(body.title || '').trim()
            || (mode === 'fixed' ? 'شراء جهاز (كاش باك ثابت)' : `فاتورة إكسسوارات/صيانة (كاش باك ${customPercent}%)`);

          if (deductFromCard > 0) {
            cust.balance = Number((Number(cust.balance) - deductFromCard).toFixed(2));
            db.transactions.unshift({
              id: 'TX-' + (Date.now() - 1),
              customerPhone: phone,
              type: 'redeem',
              title: `خصم من البطاقة على فاتورة: ${baseTitle}`,
              invoiceAmount: amount,
              creditDelta: -deductFromCard,
              date: todayISO(),
            });
          }

          if (credit > 0 || deductFromCard === 0) {
            cust.balance = Number(((Number(cust.balance) || 0) + credit).toFixed(2));
            db.transactions.unshift({
              id: 'TX-' + Date.now(),
              customerPhone: phone,
              type: 'earn',
              title: baseTitle,
              invoiceAmount: amount,
              creditDelta: credit,
              date: todayISO(),
              items: _invItems.length ? _invItems : undefined,
            });
          }

          pushNotification(
            db,
            phone,
            credit > 0 ? '💰 كاش باك جديد على بطاقتك!' : '🧾 تم تسجيل فاتورتك',
            credit > 0
              ? `تمت إضافة $${credit.toFixed(2)} (${baseTitle}) — رصيدك الآن $${cust.balance.toFixed(2)}`
              : `${baseTitle} — رصيدك الآن $${cust.balance.toFixed(2)}`,
            'cashback'
          );
                    if (amount > 0) {
            if (_invItems.length) {
              _invItems.forEach((it, idx) => {
                const totalSale = _v150Num(it.total);
                if (totalSale <= 0) return;
                const qty = Math.max(1, _v150Num(it.qty) || 1);
                const unitCost = _v150Num(it.costPrice);
                const totalCost = Number((unitCost * qty).toFixed(2));
                db.sales.unshift({
                  id: 'SAL-' + Date.now() + '-' + idx + '-' + Math.floor(10 + Math.random() * 89),
                  productId: it.productId || '',
                  name: it.name || baseTitle,
                  category: it.category || '\u0641\u0648\u0627\u062a\u064a\u0631',
                  qty,
                  unitPrice: _v150Num(it.price),
                  unitCost,
                  totalSale,
                  totalCost,
                  profit: Number((totalSale - totalCost).toFixed(2)),
                  customerPhone: phone,
                  customerName: cust.name || '',
                  date: todayISO(),
                  source: 'invoice',
                });
              });
            } else {
              const invCost = Math.max(0, Number(body.costPrice) || 0);
              db.sales.unshift({
                id: 'SAL-' + Date.now() + '-' + Math.floor(10 + Math.random() * 89),
                productId: '',
                name: baseTitle,
                category: '\u0641\u0648\u0627\u062a\u064a\u0631',
                qty: 1,
                unitPrice: amount,
                unitCost: invCost,
                totalSale: amount,
                totalCost: invCost,
                profit: Number((amount - invCost).toFixed(2)),
                customerPhone: phone,
                customerName: cust.name || '',
                date: todayISO(),
              });
            }
          }
          await saveDB(env, db);
          try { await sendLoyaltyWa(env, db, cust, baseTitle, amount, credit, false); } catch {}
          return json({ ok: true, credit, deducted: deductFromCard, netCash, balance: cust.balance });
        }

        // Redeem balance
        if (request.method === 'POST' && path === '/api/admin/redeem') {
          const body = await request.json().catch(() => ({}));
          const phone = normalizePhone(body.phone);
          const amount = Number(body.amount) || 0;
          const title = String(body.title || '').trim() || 'استخدام رصيد كارت الولاء';

          const cust = db.customers.find(c => c.phone === phone);
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);
          if (amount <= 0 || amount > Number(cust.balance)) {
            return json({ error: 'المبلغ غير صالح أو أكبر من الرصيد المتاح' }, 400);
          }

          cust.balance = Number((Number(cust.balance) - amount).toFixed(2));
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: phone,
            type: 'redeem',
            title,
            invoiceAmount: 0,
            creditDelta: -amount,
            date: todayISO(),
          });
          await saveDB(env, db);
          return json({ ok: true, balance: cust.balance });
        }

        // Redeem Requests (Require Customer Approval)
        if (request.method === 'POST' && path === '/api/admin/redeem-requests') {
          const body = await request.json().catch(() => ({}));
          const phone = normalizePhone(body.phone);
          const amount = Number(body.amount) || 0;
          const title = String(body.title || '').trim() || 'استخدام رصيد كارت الولاء';

          const cust = db.customers.find(c => c.phone === phone);
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);
          if (amount <= 0 || amount > Number(cust.balance)) {
            return json({ error: 'المبلغ غير صالح أو أكبر من الرصيد المتاح' }, 400);
          }

          const reqItem = {
            id: 'RDM-' + Math.floor(1000 + Math.random() * 9000),
            customerPhone: phone,
            customerName: cust.name,
            amount: Number(amount.toFixed(2)),
            title,
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          db.redeemRequests.unshift(reqItem);
          db.redeemRequests = db.redeemRequests.slice(0, 50);
          await saveDB(env, db);
          return json({ ok: true, request: reqItem });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/redeem-requests/')) {
          const id = decodeURIComponent(path.replace('/api/admin/redeem-requests/', ''));
          db.redeemRequests = db.redeemRequests.filter(r => r.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Products: Bulk apply cashback % or fixed $ to specific provider, sub-group, or category
        if (request.method === 'POST' && path === '/api/admin/products/bulk-cashback') {
          const body = await request.json().catch(() => ({}));
          const mode = body.mode === 'fixed' ? 'fixed' : 'percent';
          const percent = Math.max(0, Math.min(100, Number(body.percent) || 0));
          const fixedAmount = Math.max(0, Number(body.fixedAmount) || 0);
          const target = String(body.category || 'الكل');
          const matchTarget = (p) => {
            const n = String(p?.name || '');
            const txt = n + ' ' + String(p?.specs || '');
            const isUsh = /ushare|يوشير/i.test(txt);
            const isAlfa = /alfa|ألفا|الفا/i.test(txt) && !isUsh;
            const isTouch = /touch|تاتش|mtc/i.test(txt);
            const isNet = p.category === 'تشريجات إنترنت' || isUsh || isAlfa || isTouch;
            if (target === 'الكل') return true;
            if (target === '__ALFA__') return isAlfa;
            if (target === '__ALFA_GIFT__') return isAlfa && !/alfa\s*go|ألفا جو|night|5x5|ليل|booster|20\s*min|20\s*دقيقة|unlimited|ساعتين|3 أشهر|شهرين|weekly|أسبوعي|whatsapp|واتساب/i.test(txt) && !(/تشريج|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__ALFA_BOOSTER__') return isAlfa && /booster|20\s*min|20\s*دقيقة|دقائق|unlimited|ساعتين/i.test(txt) && !/night|ليل/i.test(txt);
            if (target === '__ALFA_RECHARGE__') return isAlfa && /تشريج|voucher|recharge|رصيد/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__TOUCH__') return isTouch;
            if (target === '__TOUCH_MAGIC__') return isTouch && !/whatsapp|واتساب|daily|2-days|4-days|weekly|يومي|أسبوعي|يومين|4 أيام/i.test(txt) && !(/تشريج|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__TOUCH_RECHARGE__') return isTouch && /تشريج|voucher|recharge|رصيد/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__USHARE__') return isUsh;
            if (target === '__STORE_ONLY__') return !isNet;
            return p.category === target;
          };
          let updated = 0;
          db.products.forEach(p => {
            if (matchTarget(p)) {
              p.cashback = mode === 'fixed'
                ? Number(fixedAmount.toFixed(2))
                : Number(((Number(p.price) || 0) * (percent / 100)).toFixed(2));
              updated += 1;
            }
          });
          if (!db.settings.cashbackRules || typeof db.settings.cashbackRules !== 'object') db.settings.cashbackRules = {};
          db.settings.cashbackRules[target] = { mode, value: mode === 'fixed' ? fixedAmount : percent };
          await saveDB(env, db);
          return json({ ok: true, updated, rule: db.settings.cashbackRules[target] });
        }

        // Products: Bulk Price Markup (% or fixed $)
        if (request.method === 'POST' && path === '/api/admin/products/bulk-price-markup') {
          const body = await request.json().catch(() => ({}));
          const mode = body.mode === 'fixed' ? 'fixed' : 'percent';
          const val = Number(body.value) || 0;
          const target = String(body.target || '__IMPORTED__');
          if (!Number.isFinite(val)) return json({ error: "Invalid value" }, 400);const matchTarget = (p) => {
            const n = String(p?.name || '');
            const txt = n + ' ' + String(p?.specs || '');
            const isUsh = /ushare|\u064a\u0648\u0634\u064a\u0631/i.test(txt);
            const isAlfa = /alfa|\u0623\u0644\u0641\u0627|\u0627\u0644\u0641\u0627/i.test(txt) && !isUsh;
            const isTouch = /touch|\u062a\u0627\u062a\u0634|mtc/i.test(txt);
            const isNet = p.category === '\u062a\u0634\u0631\u064a\u062c\u0627\u062a \u0625\u0646\u062a\u0631\u0646\u062a' || isUsh || isAlfa || isTouch;
            if (target === '__IMPORTED__') return !isNet && /thetechfreaks\.store/i.test(String(p.image || ''));
            if (target === '__STORE_ONLY__') return !isNet;
            if (target === '__ALFA__') return isAlfa;
            if (target === '__ALFA_GIFT__') return isAlfa && !/alfa\s*go|\u0623\u0644\u0641\u0627 \u062c\u0648|night|5x5|\u0644\u064a\u0644|booster|20\s*min|20\s*\u062f\u0642\u064a\u0642\u0629|unlimited|\u0633\u0627\u0639\u062a\u064a\u0646|3 \u0623\u0634\u0647\u0631|\u0634\u0647\u0631\u064a\u0646|weekly|\u0623\u0633\u0628\u0648\u0639\u064a|whatsapp|\u0648\u0627\u062a\u0633\u0627\u0628/i.test(txt) && !(/\u062a\u0634\u0631\u064a\u062c|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__ALFA_BOOSTER__') return isAlfa && /booster|20\s*min|20\s*\u062f\u0642\u064a\u0642\u0629|\u062f\u0642\u0627\u0626\u0642|unlimited|\u0633\u0627\u0639\u062a\u064a\u0646/i.test(txt) && !/night|\u0644\u064a\u0644/i.test(txt);
            if (target === '__ALFA_RECHARGE__') return isAlfa && /\u062a\u0634\u0631\u064a\u062c|voucher|recharge|\u0631\u0635\u064a\u062f/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__TOUCH__') return isTouch;
            if (target === '__TOUCH_MAGIC__') return isTouch && !/whatsapp|\u0648\u0627\u062a\u0633\u0627\u0628|daily|2-days|4-days|weekly|\u064a\u0648\u0645\u064a|\u0623\u0633\u0628\u0648\u0639\u064a|\u064a\u0648\u0645\u064a\u0646|4 \u0623\u064a\u0627\u0645/i.test(txt) && !(/\u062a\u0634\u0631\u064a\u062c|voucher|recharge/i.test(n) && !/gb|mb/i.test(n));
            if (target === '__TOUCH_RECHARGE__') return isTouch && /\u062a\u0634\u0631\u064a\u062c|voucher|recharge|\u0631\u0635\u064a\u062f/i.test(n) && !/gb|mb/i.test(n);
            if (target === '__USHARE__') return isUsh;
            return p.category === target;
          };
          let updated = 0;
          db.products.forEach(p => {
            if (matchTarget(p)) {
              const cur = Number(p.price) || 0;
        if (cur <= 0) return;
        if (!(Number(p.costPrice) > 0) && target === '__IMPORTED__') p.costPrice = cur;
        if (!(Number(p.basePrice) > 0)) p.basePrice = (target === '__IMPORTED__' && Number(p.costPrice) > 0) ? Number(p.costPrice) : cur;
        const base = Number(p.basePrice) || cur;
        const nextP = mode === 'fixed' ? (base + val) : (base * (1 + val / 100));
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

        // Products: Sync Telecom Bundles (Add missing + Update activation codes on existing without touching prices/cashback)
        if (request.method === 'POST' && path === '/api/admin/products/sync-telecom') {
          const body = await request.json().catch(() => ({}));
          const items = Array.isArray(body.products) ? body.products : [];
          let added = 0;
          let updatedSpecs = 0;
          const now = Date.now();
          const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
          items.forEach((item, idx) => {
            const name = String(item.name || '').trim();
            if (!name) return;
            const matchByExact = db.products.find(p => normKey(p.name) === normKey(name));
            const matchByHint = !matchByExact && item.matchHint
              ? db.products.find(p => new RegExp(item.matchHint, 'i').test(p.name) && (!item.matchProv || new RegExp(item.matchProv, 'i').test(p.name + ' ' + (p.specs || ''))))
              : null;
            const existing = matchByExact || matchByHint;
            if (existing) {
              if (item.specs && existing.specs !== item.specs) {
                existing.specs = String(item.specs).trim();
                updatedSpecs += 1;
              }
            } else {
              db.products.unshift({
                id: 'PRD-' + (now + idx) + '-' + Math.floor(Math.random() * 1000),
                name,
                category: String(item.category || 'تشريجات إنترنت').trim(),
                price: Math.max(0, Number(item.price) || 0),
                oldPrice: Math.max(0, Number(item.oldPrice) || 0),
                costPrice: Math.max(0, Number(item.costPrice) || 0),
                cashback: Math.max(0, Number(item.cashback) || 0),
                specs: String(item.specs || '').trim(),
                status: String(item.status || 'متوفر'),
                image: String(item.image || ''),
                featured: Boolean(item.featured),
              });
              added += 1;
            }
          });
          await saveDB(env, db);
          return json({ ok: true, added, updatedSpecs });
        }
        if (request.method === 'POST' && path === '/api/admin/products/fix-imported') { let fixed = 0; const catAcc = '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', catUsed = '\u0645\u0633\u062a\u0639\u0645\u0644\u0629 \u0646\u0638\u064a\u0641\u0629', stAvail = '\u0645\u062a\u0648\u0641\u0631'; db.products.forEach(p => { let ch = false; if (!p.category || /\?/.test(p.category)) { p.category = /used|open[\s-]*box/i.test((p.specs || '') + ' ' + (p.name || '')) ? catUsed : catAcc; ch = true; } if (!p.status || /\?/.test(p.status)) { p.status = stAvail; ch = true; } if (p.specs && /\?{3,}/.test(p.specs)) { p.specs = ''; ch = true; } if (ch) fixed++; }); if (fixed > 0) await saveDB(env, db); return json({ ok: true, fixed }); }
        if (request.method === 'PATCH' && path.startsWith('/api/admin/transactions/')) { const tid = decodeURIComponent(path.replace('/api/admin/transactions/', '')); const body = await request.json().catch(() => ({})); const tx = (db.transactions || []).find(t => t.id === tid); if (!tx) return json({ error: 'Not found' }, 404); if (body.title !== undefined && String(body.title).trim()) tx.title = String(body.title).trim(); if (body.invoiceAmount !== undefined) tx.invoiceAmount = Math.max(0, Number(body.invoiceAmount) || 0); await saveDB(env, db); return json({ ok: true, tx }); }
        if (request.method === 'POST' && path === '/api/admin/suppliers/check') { const body = await request.json().catch(() => ({})); const hdrs = { 'User-Agent': 'Mozilla/5.0' }; const outOfStock = [], newProducts = [], newItemsDetail = []; for (let pg = 1; pg <= 4; pg++) { const r = await fetch('https://thetechfreaks.store/wp-json/wc/store/v1/products?per_page=100&page=' + pg, { headers: hdrs }).catch(() => null); if (!r || !r.ok) break; const list = await r.json().catch(() => []); if (!Array.isArray(list) || !list.length) break; list.forEach(sp => { const nm = String(sp.name || '').trim(); const ex = db.products.find(p => String(p.name || '').trim().toLowerCase() === nm.toLowerCase()); if (ex && sp.is_in_stock === false && ex.status !== '\u0646\u0641\u062f') { if (!body?.dryRun) ex.status = '\u0646\u0641\u062f'; outOfStock.push(nm); } else if (!ex && sp.is_in_stock !== false) { const minor = sp.prices?.currency_minor_unit ? Number(sp.prices.currency_minor_unit) : 2; const pr = Math.round((Number(sp.prices?.price || 0) / Math.pow(10, minor)) * 100) / 100; if (pr > 0) { const mk = db.settings?.supplierMarkup; const finalPr = (mk && Number(mk.value)) ? Math.max(0.01, Number((mk.mode === 'fixed' ? (pr + Number(mk.value)) : (pr * (1 + Number(mk.value) / 100))).toFixed(2))) : pr; newItemsDetail.push({ name: nm, price: finalPr, costPrice: pr }); if (!body?.dryRun) db.products.unshift({ id: 'PRD-' + Date.now() + '-' + Math.floor(Math.random()*999), name: nm, category: '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062a', price: finalPr, oldPrice: 0, costPrice: pr, cashback: 0, specs: '', status: '\u0645\u062a\u0648\u0641\u0631', featured: false, image: sp.images?.[0]?.src || '' }); newProducts.push(nm); } } }); if (list.length < 100) break; } if (body?.dryRun) return json({ ok: true, dryRun: true, newCount: newItemsDetail.length, outCount: outOfStock.length, newItems: newItemsDetail.slice(0, 100), outOfStock }); db.settings.supplierSync = { checkedAt: new Date().toISOString(), outCount: outOfStock.length, newCount: newProducts.length }; await saveDB(env, db); return json({ ok: true, outCount: outOfStock.length, newCount: newProducts.length, outOfStock, newProducts }); }
        // Products: Bulk Add (1 single KV write — avoids 429 rate limit)
        if (request.method === 'POST' && path === '/api/admin/products/bulk-add') {
          const body = await request.json().catch(() => ({}));
          const items = Array.isArray(body.products) ? body.products : [];
          const existingNames = new Set(db.products.map(p => p.name));
          let added = 0;
          const now = Date.now();
          items.forEach((item, idx) => {
            const name = String(item.name || '').trim();
            const price = Number(item.price) || 0;
            if (!name || price <= 0 || existingNames.has(name)) return;
            existingNames.add(name);
            db.products.unshift({
              id: 'PRD-' + now + '-' + idx,
              name,
              category: String(item.category || 'تشريجات إنترنت'),
              price,
              costPrice: Math.max(0, Number(item.costPrice) || 0),
              stockQty: item.stockQty !== undefined && item.stockQty !== '' && item.stockQty !== null ? Math.max(0, Number(item.stockQty) || 0) : null,
              oldPrice: Math.max(0, Number(item.oldPrice) || 0),
              specs: String(item.specs || '').trim(),
              cashback: Math.max(0, Number(item.cashback) || 0),
              status: String(item.status || 'متوفر'),
              featured: Boolean(item.featured),
              image: String(item.image || ''),
            });
            added += 1;
          });
          if (added > 0) await saveDB(env, db);
          return json({ ok: true, added });
        }

        // Products: Add
        if (request.method === 'POST' && path === '/api/admin/products') {
          const body = await request.json().catch(() => ({}));
          const prod = {
            id: 'PRD-' + Date.now(),
            name: String(body.name || '').trim(),
            category: String(body.category || 'موبايلات جديدة'),
            subCategory: String(body.subCategory || '').trim(),
            useCases: Array.isArray(body.useCases) ? body.useCases.map(u => String(u || '').trim()).filter(Boolean) : [],
            price: Number(body.price) || 0,
            costPrice: Math.max(0, Number(body.costPrice) || 0),
            stockQty: body.stockQty !== undefined && body.stockQty !== '' ? Math.max(0, Number(body.stockQty) || 0) : null,
            oldPrice: Math.max(0, Number(body.oldPrice) || 0),
            specs: String(body.specs || '').trim(),
            cashback: Math.max(0, Number(body.cashback) || 0),
            status: String(body.status || 'متوفر'),
            featured: Boolean(body.featured),
            image: String(body.image || 'assets/phones.jpg'),
            variants: Array.isArray(body.variants) ? body.variants.map(v => ({
              label: String(v.label || '').trim(),
              price: Math.max(0, Number(v.price) || 0),
              oldPrice: Math.max(0, Number(v.oldPrice) || 0),
            })).filter(v => v.label && v.price > 0) : [],
          };
          if (!prod.name || prod.price <= 0) return json({ error: 'يرجى إدخال اسم وسعر صحيح للمنتج' }, 400);
          db.products.unshift(prod);
          if (body.silent !== true) {
            pushNotification(
              db,
              'ALL',
              '🆕 منتج جديد في Rinawi Tech!',
              `${prod.name} — السعر $${prod.price}${prod.cashback > 0 ? ' • كاش باك +$' + prod.cashback : ''}`,
              'product'
            );
          }
          await saveDB(env, db);
          return json({ ok: true, product: prod });
        }

        // Products: Full edit or delete
        if (path.startsWith('/api/admin/products/')) {
          const id = decodeURIComponent(path.replace('/api/admin/products/', ''));
          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            const prod = db.products.find(p => p.id === id);
            if (!prod) return json({ error: 'المنتج غير موجود' }, 404);
            if (body.name !== undefined && String(body.name).trim()) prod.name = String(body.name).trim();
            if (body.category !== undefined) prod.category = String(body.category);
            if (body.subCategory !== undefined) prod.subCategory = String(body.subCategory || '').trim();
            if (Array.isArray(body.useCases)) prod.useCases = body.useCases.map(u => String(u || '').trim()).filter(Boolean);
            if (body.price !== undefined && Number(body.price) > 0) prod.price = Number(body.price);
            if (body.costPrice !== undefined) prod.costPrice = Math.max(0, Number(body.costPrice) || 0);
            if (body.stockQty !== undefined) prod.stockQty = body.stockQty === '' || body.stockQty === null ? null : Math.max(0, Number(body.stockQty) || 0);
            if (body.oldPrice !== undefined) prod.oldPrice = Math.max(0, Number(body.oldPrice) || 0);
            if (body.specs !== undefined) prod.specs = String(body.specs).trim();
            if (body.cashback !== undefined) prod.cashback = Math.max(0, Number(body.cashback) || 0);
            if (body.status !== undefined) prod.status = String(body.status);
            if (body.featured !== undefined) prod.featured = Boolean(body.featured);
            if (body.image !== undefined && String(body.image).trim()) prod.image = String(body.image).trim();
            if (Array.isArray(body.variants)) {
              prod.variants = body.variants.map(v => ({
                label: String(v.label || '').trim(),
                price: Math.max(0, Number(v.price) || 0),
                oldPrice: Math.max(0, Number(v.oldPrice) || 0),
              })).filter(v => v.label && v.price > 0);
            }
            await saveDB(env, db);
            return json({ ok: true, product: prod });
          }
          if (request.method === 'DELETE') {
            db.products = db.products.filter(p => p.id !== id);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Repairs: Add / Complete+Bill / Update / Delete
        if (request.method === 'POST' && path === '/api/admin/repairs') {
          const body = await request.json().catch(() => ({}));
          const rep = {
            id: 'REP-' + Math.floor(500 + Math.random() * 9499),
            customerPhone: normalizePhone(body.customerPhone),
            deviceName: String(body.deviceName || '').trim(),
            issue: String(body.issue || '').trim(),
            category: String(body.category || 'أخرى').trim(),
            stageIndex: 0,
            estimatedCost: Number(body.estimatedCost) || 0,
            receivedAt: todayISO(),
            delivered: false,
            billed: false,
            deliveredAt: '',
            notes: String(body.notes || '').trim(),
          };
          if (!rep.customerPhone || !rep.deviceName) return json({ error: 'بيانات الصيانة غير مكتملة' }, 400);
          { /* __v89RepairFields */ if (rep && typeof body === "object") { rep.partCost = Math.max(0, Number(body.partCost) || 0); rep.deliveryCost = Math.max(0, Number(body.deliveryCost) || 0); if (Array.isArray(body.categories) && body.categories.length) rep.categories = body.categories; if (Array.isArray(body.issues) && body.issues.length) rep.issues = body.issues; } } db.repairs.unshift(rep); /* __v85RepairCreateWa */ if (rep && rep.customerPhone) { try { await sendWaMessage(env, rep.customerPhone, `مرحباً ${rep.customerName || ""}, تم استلام جهازك (${rep.deviceName || ""}) للصيانة في Rinawi Tech. سنبلغك بكل تحديث خطوة بخطوة.`); } catch {} }
          pushNotification(
            db,
            rep.customerPhone,
            `🔧 تم استلام جهازك للصيانة: ${rep.deviceName}`,
            `العطل: ${rep.issue || 'فحص عام'} • رقم التذكرة ${rep.id} — يمكنك متابعة حالة الصيانة مباشرة من التطبيق`,
            'repair'
          );
          await saveDB(env, db);
          return json({ ok: true, repair: rep });
        }

        if (request.method === 'POST' && path.startsWith('/api/admin/repairs/') && path.endsWith('/complete-bill')) {
          const id = decodeURIComponent(path.replace('/api/admin/repairs/', '').replace('/complete-bill', ''));
          const body = await request.json().catch(() => ({}));
          const rep = db.repairs.find(r => r.id === id);
          if (!rep) return json({ error: 'تذكرة الصيانة غير موجودة' }, 404);

          const finalCost = Math.max(0, Number(body.amount ?? rep.estimatedCost) || 0);
          const pct = body.percent !== undefined ? Number(body.percent) : Number(db.settings.loyalty.cashbackPercent);
          const addCashback = body.addCashback !== false;

          rep.stageIndex = 3;
          rep.delivered = true;
          rep.deliveredAt = todayISO();
          rep.estimatedCost = finalCost;

          let credit = 0;
          let balance = 0;
          const cust = db.customers.find(c => c.phone === rep.customerPhone);
          if (cust && addCashback && finalCost > 0 && !rep.billed) {
            credit = Number((finalCost * (Math.max(0, pct) / 100)).toFixed(2));
            cust.balance = Number(((Number(cust.balance) || 0) + credit).toFixed(2));
            balance = cust.balance;
            rep.billed = true;
            db.transactions.unshift({
              id: 'TX-' + Date.now(),
              customerPhone: cust.phone,
              type: 'earn',
              title: `صيانة (${rep.category || 'عام'}): ${rep.deviceName} — ${rep.issue}`,
              invoiceAmount: finalCost,
              creditDelta: credit,
              date: todayISO(),
            });
          } else if (cust) {
            balance = Number(cust.balance) || 0;
          }

          pushNotification(db, rep.customerPhone, `تم تسليم جهازك: ${rep.deviceName}`, credit > 0 ? `تمت إضافة ${credit}$ كاش باك إلى بطاقتك!` : 'شكراً لتعاملك مع Rinawi Tech', 'repair');
          await saveDB(env, db);
          if (cust) { try { await sendLoyaltyWa(env, db, cust, `صيانة: ${rep.deviceName}`, finalCost, credit, false); } catch {} }
          return json({ ok: true, repair: rep, credit, balance });
        }

        if (path.startsWith('/api/admin/repairs/')) {
          const id = decodeURIComponent(path.replace('/api/admin/repairs/', ''));
          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            const rep = db.repairs.find(r => r.id === id);
            if (!rep) return json({ error: 'تذكرة الصيانة غير موجودة' }, 404);
            if (body.stageIndex !== undefined) {
              const idx = Number(body.stageIndex);
              if (idx >= 0 && idx <= 3) rep.stageIndex = idx;
            }
            if (body.deviceName !== undefined && String(body.deviceName).trim()) rep.deviceName = String(body.deviceName).trim();
            if (body.issue !== undefined && String(body.issue).trim()) rep.issue = String(body.issue).trim();
            if (body.category !== undefined) rep.category = String(body.category).trim() || 'أخرى';
            if (body.estimatedCost !== undefined) rep.estimatedCost = Math.max(0, Number(body.estimatedCost) || 0);
            if (body.notes !== undefined) rep.notes = String(body.notes).trim();
            if (body.delivered !== undefined) {
              rep.delivered = Boolean(body.delivered);
              if (rep.delivered && !rep.deliveredAt) rep.deliveredAt = todayISO();
            }
            if (body.stageIndex !== undefined) {
              const stageNames = ['تم الاستلام', 'قيد الفحص', 'قيد التصليح', 'جاهز للتسليم'];
              pushNotification(db, rep.customerPhone, `تحديث صيانة: ${rep.deviceName}`, `أصبحت حالة جهازك الآن: ${stageNames[rep.stageIndex] || 'قيد العمل'}`, 'repair');
              try { await sendWaMessage(env, rep.customerPhone, `مرحباً، تحديث من Rinawi Tech بخصوص جهازك (${rep.deviceName}): أصبحت الحالة الآن: ${stageNames[rep.stageIndex] || 'قيد العمل'}.`); } catch {}
            }
            await saveDB(env, db);
            return json({ ok: true, repair: rep });
          }
          if (request.method === 'DELETE') {
            db.repairs = db.repairs.filter(r => r.id !== id);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Warranties: Add / Delete
        if (request.method === 'POST' && path === '/api/admin/warranties') {
          const body = await request.json().catch(() => ({}));
          const wrn = {
            id: 'WRN-' + Math.floor(900 + Math.random() * 9099),
            customerPhone: normalizePhone(body.customerPhone),
            itemName: String(body.itemName || '').trim(),
            imei: String(body.imei || '').trim(),
            purchaseDate: String(body.purchaseDate || todayISO()),
            durationMonths: Number(body.durationMonths) || 3,
          };
          if (!wrn.customerPhone || !wrn.itemName || !wrn.imei) return json({ error: 'بيانات الكفالة غير مكتملة' }, 400);
          db.warranties.unshift(wrn);
          pushNotification(
            db,
            wrn.customerPhone,
            `🛡️ تم تفعيل كفالتك الرقمية: ${wrn.itemName}`,
            `المدة: ${wrn.durationMonths} أشهر • IMEI: ${wrn.imei}`,
            'warranty'
          );
          await saveDB(env, db);
          return json({ ok: true, warranty: wrn });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/warranties/')) {
          const id = decodeURIComponent(path.replace('/api/admin/warranties/', ''));
          db.warranties = db.warranties.filter(w => w.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }
        // Sales & Profit Ledger
        if (request.method === 'POST' && path === '/api/admin/sales') {
          const body = await request.json().catch(() => ({}));
          const qty = Math.max(1, Number(body.qty) || 1);
          const salePrice = Math.max(0, Number(body.salePrice) || 0);
          const costPrice = Math.max(0, Number(body.costPrice) || 0);
          const name = String(body.name || '').trim();
          const category = String(body.category || 'إكسسوارات').trim();
          const date = String(body.date || todayISO()).slice(0, 10);
          const productId = body.productId ? String(body.productId) : '';
          const customerPhone = normalizePhone(body.customerPhone);

          if (!name || salePrice <= 0) return json({ error: 'يرجى إدخال اسم المنتج وسعر المبيع' }, 400);

          const totalSale = Number((salePrice * qty).toFixed(2));
          const totalCost = Number((costPrice * qty).toFixed(2));
          const profit = Number((totalSale - totalCost).toFixed(2));

          const sale = {
            id: 'SAL-' + Date.now(),
            productId,
            name,
            category,
            qty,
            unitPrice: salePrice,
            unitCost: costPrice,
            totalSale,
            totalCost,
            profit,
            customerPhone,
            date,
          };
          db.sales.unshift(sale);

          // Decrement stock if linked to a product with tracked stockQty
          if (productId) {
            const prod = db.products.find(p => p.id === productId);
            if (prod && prod.stockQty !== null && prod.stockQty !== undefined) {
              prod.stockQty = Math.max(0, Number(prod.stockQty) - qty);
              if (prod.stockQty === 0) prod.status = 'نفد';
              else if (prod.stockQty === 1) prod.status = 'آخر قطعة';
            }
          }

          // Optional cashback for linked customer
          let credit = 0;
          if (customerPhone && body.addCashback) {
            const cust = db.customers.find(c => c.phone === customerPhone);
            if (cust) {
              const pct = body.cashbackPercent !== undefined ? Math.max(0, Math.min(100, Number(body.cashbackPercent) || 0)) : (Number(db.settings.loyalty.cashbackPercent) || 0);
              credit = Number((totalSale * (pct / 100)).toFixed(2));
              if (credit > 0) {
                cust.balance = Number(((Number(cust.balance) || 0) + credit).toFixed(2));
                db.transactions.unshift({
                  id: 'TX-' + Date.now(),
                  customerPhone,
                  type: 'earn',
                  title: `شراء: ${name} (×${qty})`,
                  invoiceAmount: totalSale,
                  creditDelta: credit,
                  date,
                });
                pushNotification(db, customerPhone, 'رصيد كاش باك جديد!', `تمت إضافة $${credit.toFixed(2)} إلى بطاقتك بعد شراء ${name}`, 'cashback');
              }
            }
          }

          await saveDB(env, db);
          const _cSale = customerPhone ? db.customers.find(c => c.phone === customerPhone) : null;
          if (_cSale && credit > 0) { try { await sendLoyaltyWa(env, db, _cSale, `${name} (×${qty})`, totalSale, credit, false); } catch {} }
          return json({ ok: true, sale, credit });
        }

                if ((request.method === 'PUT' || request.method === 'PATCH') && path.startsWith('/api/admin/sales/')) {
          const id = decodeURIComponent(path.replace('/api/admin/sales/', '')).trim();
          const body = await request.json().catch(() => ({}));
          const s = (db.sales || []).find(x => String(x.id) === id);
          if (!s) return json({ error: 'Sale not found' }, 404);
          if (body.productName || body.itemName || body.name) {
            const nm = String(body.productName || body.itemName || body.name).trim();
            if (nm) { s.name = nm; s.productName = nm; s.itemName = nm; }
          }
          if (body.totalSale !== undefined || body.salePrice !== undefined) {
            const amt = Math.max(0, Number(body.totalSale ?? body.salePrice ?? s.totalSale) || 0);
            s.totalSale = amt; s.salePrice = amt;
          }
          if (body.profit !== undefined) {
            s.profit = Number(body.profit) || 0;
          }
          await saveDB(env, db);
          return json({ ok: true, sale: s });
        }

                if (request.method === 'POST' && /^\/api\/admin\/sales\/[^\/]+\/return$/.test(path)) {
          const id = decodeURIComponent(path.replace('/api/admin/sales/', '').replace('/return', '')).trim();
          const body = await request.json().catch(() => ({}));
          const s = (db.sales || []).find(x => String(x.id) === id);
          if (!s) return json({ error: 'Sale not found' }, 404);
          const curQty = Math.max(1, Number(s.qty) || 1);
          const curSale = Math.max(0, Number(s.totalSale ?? s.salePrice ?? s.total ?? 0));
          const curCost = Math.max(0, Number(s.totalCost ?? s.cost ?? 0));
          const retQty = Math.min(curQty, Math.max(1, Number(body.returnQty) || 1));
          const retAmt = Math.min(curSale, Math.max(0, Number(body.returnAmount) || 0));
          const restock = body.restock !== false;
          const refundMethod = body.refundMethod === 'credit' ? 'credit' : 'cash';
          const unitCost = curQty > 0 ? (curCost / curQty) : 0;
          const retCost = Math.min(curCost, Number((unitCost * retQty).toFixed(2)));
          s.totalSale = Number(Math.max(0, curSale - retAmt).toFixed(2));
          s.salePrice = s.totalSale;
          if (restock) s.totalCost = Number(Math.max(0, curCost - retCost).toFixed(2));
          s.profit = Number((s.totalSale - s.totalCost).toFixed(2));
          s.qty = Math.max(0, curQty - retQty);
          if (!Array.isArray(s.returns)) s.returns = [];
          s.returns.push({ date: todayISO(), qty: retQty, amount: retAmt, method: refundMethod, restock, reason: String(body.reason || '').trim() });
          if (restock && s.productId) {
            const prod = (db.products || []).find(p => p.id === s.productId);
            if (prod && prod.stockQty !== null && prod.stockQty !== undefined) {
              prod.stockQty = Math.max(0, Number(prod.stockQty) + retQty);
              prod.status = prod.stockQty === 0 ? '\u0646\u0641\u062f' : (prod.stockQty === 1 ? '\u0622\u062e\u0631 \u0642\u0637\u0639\u0629' : '\u0645\u062a\u0648\u0641\u0631');
            }
          }
          if (refundMethod === 'credit' && s.customerPhone && retAmt > 0) {
            const ph = normalizePhone(s.customerPhone);
            const cust = (db.customers || []).find(c => normalizePhone(c.phone) === ph);
            if (cust) {
              cust.balance = Number(((Number(cust.balance) || 0) + retAmt).toFixed(2));
              db.transactions.unshift({
                id: 'TX-' + Date.now(),
                customerPhone: cust.phone,
                type: 'earn',
                title: '\u0645\u0631\u062a\u062c\u0639 \u0639\u0644\u0649 \u0627\u0644\u0631\u0635\u064a\u062f: ' + (s.name || ''),
                invoiceAmount: 0,
                creditDelta: retAmt,
                date: todayISO()
              });
              if (typeof pushNotification === 'function') {
                pushNotification(db, cust.phone, '\u21a9\ufe0f \u0625\u0636\u0627\u0641\u0629 \u0631\u0635\u064a\u062f \u0645\u0631\u062a\u062c\u0639', '\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 $' + retAmt.toFixed(2) + ' \u0625\u0644\u0649 \u0628\u0637\u0627\u0642\u062a\u0643 \u0628\u0639\u062f \u062a\u0631\u062c\u064a\u0639 ' + (s.name || ''), 'info');
              }
            }
          }
          await saveDB(env, db);
          return json({ ok: true, sale: s });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/sales/')) {
      const id = decodeURIComponent(path.replace('/api/admin/sales/', '')).trim();
      const idx = (db.sales || []).findIndex(s => String(s.id) === id);
      if (idx === -1) return json({ error: 'Sale not found' }, 404);
      db.sales.splice(idx, 1);
      await saveDB(env, db);
      return json({ ok: true });
    }

        // Admin Orders Management (Update status / Complete + Auto Sale + Cashback / Delete)
        if (path.startsWith('/api/admin/orders/')) {
          const id = decodeURIComponent(path.replace('/api/admin/orders/', ''));
          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            const ord = db.orders.find(o => o.id === id);
            if (!ord) return json({ error: 'الطلب غير موجود' }, 404);
            const newStatus = String(body.status || ord.status);
            ord.status = newStatus;

            let creditAdded = 0;
            if (newStatus === 'completed' && body.recordSale && !ord.recordedSale) {
              ord.recordedSale = true;
              const nowTs = Date.now();
              (ord.items || []).forEach((it, idx) => {
                const totalSale = Number(((Number(it.price) || 0) * (Number(it.qty) || 1)).toFixed(2));
                const totalCost = Number(((Number(it.costPrice) || 0) * (Number(it.qty) || 1)).toFixed(2));
                db.sales.unshift({
                  id: 'SAL-' + nowTs + '-' + idx,
                  productId: it.productId || '',
                  name: it.name,
                  category: it.category || 'إكسسوارات',
                  qty: Number(it.qty) || 1,
                  unitPrice: Number(it.price) || 0,
                  unitCost: Number(it.costPrice) || 0,
                  totalSale,
                  totalCost,
                  profit: Number((totalSale - totalCost).toFixed(2)),
                  customerPhone: ord.customerPhone,
                  date: todayISO(),
                });
                if (it.productId) {
                  const p = db.products.find(x => x.id === it.productId);
                  if (p && p.stockQty !== null && p.stockQty !== undefined) {
                    p.stockQty = Math.max(0, Number(p.stockQty) - (Number(it.qty) || 1));
                    if (p.stockQty === 0) p.status = 'نفد';
                    else if (p.stockQty === 1) p.status = 'آخر قطعة';
                  }
                }
              });

              const cust = db.customers.find(c => c.phone === ord.customerPhone);
              if (cust && body.addCashback !== false) {
                creditAdded = Number(ord.totalCashback) || 0;
                if (creditAdded <= 0) {
                  const pct = Number(db.settings.loyalty.cashbackPercent) || 0;
                  creditAdded = Number(((Number(ord.total) || 0) * (pct / 100)).toFixed(2));
                }
                if (creditAdded > 0) {
                  cust.balance = Number(((Number(cust.balance) || 0) + creditAdded).toFixed(2));
                  db.transactions.unshift({
                    id: 'TX-' + Date.now(),
                    customerPhone: cust.phone,
                    type: 'earn',
                    title: `طلب متجر #${ord.id}`,
                    invoiceAmount: Number(ord.total) || 0,
                    creditDelta: creditAdded,
                    date: todayISO(),
                  });
                }
              }
              pushNotification(db, ord.customerPhone, `تم تنفيذ طلبك #${ord.id} ✓`, creditAdded > 0 ? `تمت إضافة $${creditAdded.toFixed(2)} كاش باك إلى بطاقتك!` : 'شكراً لطلبك من Rinawi Tech', 'promo');
              try { await sendWaMessage(env, ord.customerPhone, `مرحباً ${ord.customerName}، تم تنفيذ طلبك #${ord.id} في Rinawi Tech بنجاح!${creditAdded > 0 ? ' تمت إضافة $' + creditAdded.toFixed(2) + ' كاش باك إلى بطاقتك.' : ''}`); } catch {}
            } else if (newStatus === 'processing') {
              pushNotification(db, ord.customerPhone, `طلبك #${ord.id} قيد التجهيز`, 'جاري تجهيز طلبك في Rinawi Tech الآن', 'promo');
              try { await sendWaMessage(env, ord.customerPhone, `مرحباً ${ord.customerName}، طلبك #${ord.id} في Rinawi Tech أصبح الآن قيد التجهيز!`); } catch {}
            }

            await saveDB(env, db);
            return json({ ok: true, order: ord, creditAdded });
          }

          if (request.method === 'DELETE') {
            db.orders = db.orders.filter(o => o.id !== id);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Ushare & Monthly Subscriptions (1323 Activation + 30-Day Renewal Tracker)
        if (request.method === 'POST' && path === '/api/admin/subscriptions/send-reminders') {
          const body = await request.json().catch(() => ({}));
          const res = await runSubRenewalReminders(env, db, body.force !== false);
          return json({ ok: true, ...res });
        }

            if (request.method === 'POST' && path === '/api/admin/v125-invoice-debt-wa') {
      const b121 = await request.json().catch(() => ({}));
      const p121 = normalizePhone(b121.customerPhone || '');
      if (p121 && env.WASENDER_TOKEN) {
        const to121 = p121.startsWith('961') ? p121 : '961' + p121.replace(/^0+/, '');
        const rate = Number(b121.lbpRate || (db.settings && db.settings.lbpRate) || 90000) || 90000;
        const desc = String(b121.description || '\u0645\u0634\u062a\u0631\u064a\u0627\u062a').trim();
        const remUsd = Math.max(0, Number(b121.amount || 0));
        const paidUsd = Math.max(0, Number(b121.paidAmount || 0));
        const totUsd = Math.max(0, Number(b121.totalAmount || (remUsd + paidUsd)));
        const isLbpPay = String(b121.paidCurrency || '').toUpperCase() === 'LBP' || Number(b121.paidLbp || 0) > 0;
        const openDebts = (db.debts || []).filter(d => !d.settled && normalizePhone(d.customerPhone) === p121);
        const totalOpenUsd = openDebts.reduce((s, d) => s + Math.max(0, Number(d.remainingUsd != null ? d.remainingUsd : ((Number(d.totalAmount)||0) - (Number(d.paidAmount)||0)))), 0);
        const prevUsd = Math.max(0, Number((totalOpenUsd - remUsd).toFixed(2)));
        let payLines = '';
        if (isLbpPay) {
          const paidLbpVal = Math.round(Number(b121.paidLbp) || (paidUsd * rate));
          const remLbp = Math.max(0, Math.round(totUsd * rate - paidLbpVal));
          const totalOpenLbp = Math.round(totalOpenUsd * rate);
          const prevLbp = Math.max(0, totalOpenLbp - remLbp);
          payLines = `\u2022 \u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629: $${totUsd.toFixed(2)} (${Math.round(totUsd * rate).toLocaleString('en-US')} \u0644.\u0644.)\n\u2022 \u0627\u0644\u0645\u062f\u0641\u0648\u0639: ${paidLbpVal.toLocaleString('en-US')} \u0644.\u0644.\n\u2022 \u0627\u0644\u0645\u062a\u0628\u0642\u064a \u0645\u0646 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629: ${remLbp.toLocaleString('en-US')} \u0644.\u0644.`;
          if (prevUsd > 0.01) {
            payLines += `\n\u2022 \u0627\u0644\u062f\u064a\u0646 \u0627\u0644\u0633\u0627\u0628\u0642: ${prevLbp.toLocaleString('en-US')} \u0644.\u0644.\n\u2022 *\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u062f\u064a\u0646 \u0627\u0644\u0643\u0644\u064a:* ${totalOpenLbp.toLocaleString('en-US')} \u0644.\u0644. ($${totalOpenUsd.toFixed(2)})`;
          }
        } else {
          payLines = `\u2022 \u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629: $${totUsd.toFixed(2)}` + (paidUsd > 0 ? `\n\u2022 \u0627\u0644\u0645\u062f\u0641\u0648\u0639: $${paidUsd.toFixed(2)}` : '') + `\n\u2022 \u0627\u0644\u0645\u062a\u0628\u0642\u064a \u0645\u0646 \u0627\u0644\u0641\u0627\u062a\u0648\u0631\u0629: $${remUsd.toFixed(2)}`;
          if (prevUsd > 0.01) {
            payLines += `\n\u2022 \u0627\u0644\u062f\u064a\u0646 \u0627\u0644\u0633\u0627\u0628\u0642: $${prevUsd.toFixed(2)}\n\u2022 *\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u062f\u064a\u0646 \u0627\u0644\u0643\u0644\u064a:* $${totalOpenUsd.toFixed(2)}`;
          }
        }
        const msg121 = `\ud83e\uddfe *\u0641\u0627\u062a\u0648\u0631\u0629 \u0645\u0646 \u0631\u064a\u0646\u0627\u0648\u064a \u062a\u0643 (\u0645\u0633\u062c\u0651\u0644\u0629 \u0643\u0640 \u062f\u064a\u0646)*\n\u0645\u0631\u062d\u0628\u0627\u064b ${b121.customerName || ''}\n\u2022 \u0627\u0644\u062e\u062f\u0645\u0629/\u0627\u0644\u0645\u0646\u062a\u062c: ${desc}\n${payLines}\n\u0634\u0643\u0631\u0627\u064b \u0644\u062a\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627.`;
        await fetch('https://www.wasenderapi.com/api/send-message', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + env.WASENDER_TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: to121, text: msg121 })
        }).catch(() => {});
      }
      return json({ ok: true });
    }
    if (request.method === 'POST' && path === '/api/admin/v125-debt-pay-wa') {
      const b122 = await request.json().catch(() => ({}));
      const p122 = String(b122.customerPhone || '').replace(/\D/g, '');
      if (p122 && env.WASENDER_TOKEN) {
        const to122 = p122.startsWith('961') ? p122 : '961' + p122.replace(/^0+/, '');
        const paid122 = Number(b122.paidAmount || 0).toFixed(2);
        const rem122 = Number(b122.remainingTotal || 0);
        const msg122 = rem122 <= 0.01
          ? `✅ *إشعار تسديد دين — ريناوي تك*\nمرحباً ${b122.customerName || ''}\nتم استلام دفعة بقيمة *${paid122}*.\n🎉 *تم تسديد كامل حسابك ولم يعد عليك أي دين.*`
          : `💵 *إشعار دفعة على الحساب — ريناوي تك*\nمرحباً ${b122.customerName || ''}\nتم استلام دفعة بقيمة *${paid122}*.\n📌 *المتبقي عليك حالياً:* ${rem122.toFixed(2)}`;
        await fetch('https://www.wasenderapi.com/api/send-message', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + env.WASENDER_TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: to122, text: msg122 })
        }).catch(() => {});
      }
      return json({ ok: true });
    }
        if (request.method === 'POST' && path === '/api/admin/v125-sub-remind-wa') {
      const b124 = await request.json().catch(() => ({}));
      const p124 = String(b124.customerPhone || '').replace(/\D/g, '');
      if (p124 && env.WASENDER_TOKEN) {
        const to124 = p124.startsWith('961') ? p124 : '961' + p124.replace(/^0+/, '');
        const rem124 = Number(b124.daysLeft || 0);
        const msg124 = `🔔 *تذكير باشتراكك — ريناوي تك*\nمرحباً ${b124.customerName || ''}\n• الباقة: *${b124.planName || ''}*\n• متبقي على الانتهاء: *${rem124} يوم*\nللتجديد قبل الانقطاع يرجى التواصل معنا.`;
        await fetch('https://www.wasenderapi.com/api/send-message', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + env.WASENDER_TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: to124, text: msg124 })
        }).catch(() => {});
      }
      return json({ ok: true });
    }
    if (request.method === 'POST' && path === '/api/admin/subscriptions') {
          const body = await request.json().catch(() => ({}));
          const phone = normalizePhone(body.customerPhone || body.phone);
          const planName = String(body.planName || body.plan || body.serviceName || body.title || '').trim();
          const price = Math.max(0, Number(body.price) || 0);
          const costPrice = Math.max(0, Number(body.costPrice) || 0);
          const activationCode = String(body.activationCode || body.code || '').trim();
          const smsTo = String(body.smsTo || '1323').trim() || '1323';
          const durationDays = Math.max(1, Number(body.durationDays) || 30);
          const cust = db.customers.find(c => c.phone === phone);
          if (!phone || !planName) return json({ error: 'يرجى اختيار الزبون والخدمة' }, 400);

          const startDate = todayISO();
          const expiresAtTs = Date.now() + durationDays * 86400000;
          const expiresAt = new Date(expiresAtTs).toISOString().slice(0, 10);
          const sub = {
            id: 'SUB-' + Math.floor(1000 + Math.random() * 9000),
            customerPhone: phone,
            customerName: cust ? cust.name : String(body.customerName || phone),
            planName,
            price,
            costPrice,
            profit: Number((price - costPrice).toFixed(2)),
            activationCode,
            smsTo,
            rawSms: String(body.rawSms || '').trim(),
            startDate,
            expiresAt,
            expiresAtTs,
            durationDays,
            lastReminderDate: '',
            status: 'active',
            createdAt: new Date().toISOString(),
          };
          db.subscriptions.unshift(sub);

          if (body.recordSale !== false && !body.isDebt && price > 0) {
            db.sales.unshift({
              id: 'SAL-' + Date.now(),
              productId: '',
              name: planName,
              category: 'تشريجات إنترنت',
              qty: 1,
              unitPrice: price,
              unitCost: costPrice,
              totalSale: price,
              totalCost: costPrice,
              profit: Number((price - costPrice).toFixed(2)),
              customerPhone: phone,
              date: startDate,
            });
          }

          const msgBody = activationCode
            ? `لتفعيل ${planName} أرسل "${activationCode}" إلى الرقم ${smsTo} — صالحة حتى ${expiresAt}`
            : `تم تفعيل اشتراكك في ${planName} بنجاح — صالح حتى ${expiresAt}`;
          /*__v81UshareCashback*/
          let subCashback = 0;
          if (cust && price > 0 && !body.skipCashback && !body.isDebt) {
            const matchedProd = (db.products || []).find(p => String(p.name || '').trim().toLowerCase() === planName.toLowerCase());
            if (matchedProd && Number(matchedProd.cashback) > 0) {
              subCashback = Number(Number(matchedProd.cashback).toFixed(2));
            } else {
              const tierInfo = computeCustomerTier(db, cust.phone);
              const pct = Number(db.settings?.loyalty?.cashbackPercent ?? 3) + (Number(tierInfo?.bonusPercent) || 0);
              subCashback = Math.max(0, Number((price * (pct / 100)).toFixed(2)));
            }
            if (subCashback > 0) {
              cust.balance = Number(((Number(cust.balance) || 0) + subCashback).toFixed(2));
              db.transactions.unshift({ id: 'TX-' + Date.now(), customerPhone: cust.phone, type: 'earn', title: `اشتراك يوشير: ${planName}`, invoiceAmount: price, creditDelta: subCashback, date: startDate });
            }
          }
          pushNotification(db, phone, `تم تفعيل اشتراكك: ${planName}`, msgBody + (subCashback > 0 ? ` • +${subCashback.toFixed(2)} كاش باك` : ''), 'promo');
          await saveDB(env, db);
          if (cust && !body.skipWa && !body.isDebt) { try { await sendLoyaltyWa(env, db, cust, `اشتراك يوشير: ${planName}` + (activationCode ? ` (كود ${smsTo}: ${activationCode})` : ''), price, subCashback, false); } catch {} }
          return json({ ok: true, subscription: sub });
        }

        if (request.method === 'POST' && path.startsWith('/api/admin/subscriptions/') && path.endsWith('/renew')) {
          const id = decodeURIComponent(path.replace('/api/admin/subscriptions/', '').replace('/renew', ''));
          const body = await request.json().catch(() => ({}));
          const sub = db.subscriptions.find(s => s.id === id);
          if (!sub) return json({ error: 'الاشتراك غير موجود' }, 404);
          const days = Math.max(1, Number(body.durationDays) || 30);
          const baseMs = Math.max(Date.now(), Number(sub.expiresAtTs) || new Date(sub.expiresAt + 'T23:59:59Z').getTime() || Date.now());
          sub.startDate = todayISO();
          sub.expiresAtTs = baseMs + days * 86400000;
          sub.expiresAt = new Date(sub.expiresAtTs).toISOString().slice(0, 10);
          sub.durationDays = days;
          sub.lastReminderDate = '';
          if (body.activationCode !== undefined && String(body.activationCode).trim()) sub.activationCode = String(body.activationCode).trim();
          if (body.price !== undefined) sub.price = Math.max(0, Number(body.price) || 0);
          if (body.costPrice !== undefined) sub.costPrice = Math.max(0, Number(body.costPrice) || 0);
          sub.profit = Number(((Number(sub.price) || 0) - (Number(sub.costPrice) || 0)).toFixed(2));
          sub.status = 'active';

          if (body.recordSale !== false && sub.price > 0) {
            db.sales.unshift({
              id: 'SAL-' + Date.now(),
              productId: '',
              name: `تجديد: ${sub.planName}`,
              category: 'تشريجات إنترنت',
              qty: 1,
              unitPrice: sub.price,
              unitCost: sub.costPrice,
              totalSale: sub.price,
              totalCost: sub.costPrice,
              profit: sub.profit,
              customerPhone: sub.customerPhone,
              date: todayISO(),
            });
          }
          let renCashback = 0;
          const renCust = db.customers.find(c => c.phone === sub.customerPhone);
          if (renCust && Number(sub.price) > 0) {
            const matchedProd = (db.products || []).find(p => String(p.name || '').trim().toLowerCase() === String(sub.planName || '').trim().toLowerCase());
            if (matchedProd && Number(matchedProd.cashback) > 0) {
              renCashback = Number(Number(matchedProd.cashback).toFixed(2));
            } else {
              const tierInfo = computeCustomerTier(db, renCust.phone);
              const pct = Number(db.settings?.loyalty?.cashbackPercent ?? 3) + (Number(tierInfo?.bonusPercent) || 0);
              renCashback = Math.max(0, Number((Number(sub.price) * (pct / 100)).toFixed(2)));
            }
            if (renCashback > 0) {
              renCust.balance = Number(((Number(renCust.balance) || 0) + renCashback).toFixed(2));
              db.transactions.unshift({ id: 'TX-' + Date.now(), customerPhone: renCust.phone, type: 'earn', title: `تجديد يوشير: ${sub.planName}`, invoiceAmount: Number(sub.price), creditDelta: renCashback, date: todayISO() });
            }
          }
          pushNotification(db, sub.customerPhone, `تم تجديد اشتراكك: ${sub.planName}`, `تم التجديد لشهر جديد حتى ${sub.expiresAt}` + (renCashback > 0 ? ` • +${renCashback.toFixed(2)} كاش باك` : ''), 'promo');
          await saveDB(env, db);
          if (renCust) { try { await sendLoyaltyWa(env, db, renCust, `تجديد يوشير: ${sub.planName}`, Number(sub.price) || 0, renCashback, false); } catch {} }
          return json({ ok: true, subscription: sub });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/subscriptions/')) {
          const id = decodeURIComponent(path.replace('/api/admin/subscriptions/', ''));
          db.subscriptions = db.subscriptions.filter(s => s.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Expenses & Stock Purchases (رأس المال المدفوع على البضاعة + المصاريف اليومية)
        if (request.method === 'POST' && path === '/api/admin/expenses') {
          const body = await request.json().catch(() => ({}));
          const type = body.type === 'stock_purchase' ? 'stock_purchase' : 'expense';
          const title = String(body.title || '').trim();
          const category = String(body.category || (type === 'stock_purchase' ? 'إكسسوارات' : 'مصروف يومي')).trim();
          const qty = Math.max(1, Number(body.qty) || 1);
          const unitCost = Math.max(0, Number(body.unitCost) || 0);
          const unitSell = Math.max(0, Number(body.unitSell) || 0);
          const totalCost = body.totalCost !== undefined && Number(body.totalCost) > 0
            ? Number(Number(body.totalCost).toFixed(2))
            : Number((unitCost * qty).toFixed(2));
          const effUnitCost = qty > 0 ? Number((totalCost / qty).toFixed(2)) : unitCost;
          const expectedRevenue = type === 'stock_purchase' ? Number((unitSell * qty).toFixed(2)) : 0;
          const expectedProfit = type === 'stock_purchase' ? Number((expectedRevenue - totalCost).toFixed(2)) : 0;
          const date = String(body.date || todayISO()).slice(0, 10);
          if (!title || totalCost <= 0) return json({ error: 'يرجى إدخال الوصف والمبلغ المدفوع' }, 400);

          const rec = {
            id: 'EXP-' + Date.now(),
            type,
            title,
            category,
            qty,
            unitCost: effUnitCost,
            unitSell,
            totalCost,
            expectedRevenue,
            expectedProfit,
            notes: String(body.notes || '').trim(),
            date,
            createdAt: new Date().toISOString(),
          };
          db.expenses.unshift(rec);
          db.expenses = db.expenses.slice(0, 300);

          if (type === 'stock_purchase' && body.addToStore && unitSell > 0) {
            const existing = db.products.find(p => String(p.name || '').trim().toLowerCase() === title.toLowerCase());
            if (existing) {
              existing.costPrice = effUnitCost;
              existing.price = unitSell;
              existing.stockQty = (Number(existing.stockQty) || 0) + qty;
              if (existing.status === 'نفد') existing.status = 'متوفر';
            } else {
              db.products.unshift({
                id: 'PRD-' + Date.now(),
                name: title,
                category,
                price: unitSell,
                costPrice: effUnitCost,
                stockQty: qty,
                oldPrice: 0,
                specs: String(body.notes || '').trim(),
                cashback: 0,
                status: 'متوفر',
                featured: false,
                image: 'assets/phones.jpg',
                variants: [],
              });
            }
          }

          await saveDB(env, db);
          return json({ ok: true, expense: rec });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/expenses/')) {
          const id = decodeURIComponent(path.replace('/api/admin/expenses/', ''));
          db.expenses = db.expenses.filter(x => x.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Debts & Deposits Ledger (دفتر الديون والعربون)
// === V52_ADMIN_USHARE_START ===
if (path === '/api/admin/ushare-notify' && request.method === 'POST') {
  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').trim();
  const orderId = String(body.orderId || '').trim();
  const cPh = normalizePhone(body.customerPhone || body.usharePhone || '');
  const uPh = String(body.usharePhone || body.customerPhone || '').trim();
  if (!code) return json({ error: '\u0623\u062f\u062e\u0644 \u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0623\u0648\u0644\u0627\u064b' }, 400);
  const cust = (db.customers || []).find(c => c.phone === cPh) || (db.customers || []).find(c => c.phone === normalizePhone(uPh));
  if (!cust) return json({ error: '\u0627\u0644\u0632\u0628\u0648\u0646 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f' }, 404);
  cust.pendingUshare = {
    orderId,
    code,
    phone: uPh,
    plan: String(body.plan || 'Ushare 1323'),
    updatedAt: new Date().toISOString()
  };
  if (orderId && Array.isArray(db.orders)) {
    const ord = db.orders.find(o => String(o.id || '') === orderId || ('ORD-' + String(o.id || '')) === orderId || String(o.orderNumber || '') === orderId);
    if (ord) {
      ord.ushareCode = code;
      ord.usharePhone = uPh;
    }
  }
  const uUrl = getSiteUrl(env, db) + 'index.html?u1323=' + encodeURIComponent(code);
  pushNotification(
    db,
    cust.phone,
    '\ud83d\udce1 \u0643\u0648\u062f \u062a\u0641\u0639\u064a\u0644 \u0627\u0644\u064a\u0648\u0634\u064a\u0631 (1323) \u062c\u0627\u0647\u0632!',
    '\u0631\u0642\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644: ' + code + ' \u2014 \u0627\u0636\u063a\u0637 \u0644\u0644\u062a\u0641\u0639\u064a\u0644 \u0639\u0644\u0649 1323 \u0641\u0648\u0631\u0627\u064b.',
    'promo',
    uUrl
  );
  await saveDB(env, db);
  return json({ ok: true, pendingUshare: cust.pendingUshare });
}
// === V52_ADMIN_USHARE_END ===
// === V41_DEBTS_START ===
const _v48NormName = (s) => String(s || '').trim().toLowerCase()
  .replace(/[\u0622\u0623\u0625]/g, '\u0627')
  .replace(/\u0629/g, '\u0647')
  .replace(/\u0649/g, '\u064a')
  .replace(/[\u064b-\u065f\u0670]/g, '')
  .replace(/\s+/g, ' ');
const _v48EnsureCustomer = (dbObj, name, rawPhone) => {
  const cleanName = String(name || '').trim();
  if (!cleanName) return false;
  dbObj.customers = dbObj.customers || [];
  const normN = _v48NormName(cleanName);
  const ph = rawPhone ? normalizePhone(rawPhone) : '';
  const isRealPh = !!(ph && !(ph.startsWith('00') && ph.length === 8));
  let existing = isRealPh ? dbObj.customers.find(c => c.phone === ph) : null;
  if (!existing) existing = dbObj.customers.find(c => _v48NormName(c.name) === normN);
  if (existing) {
    if (isRealPh && (!existing.phone || (existing.phone.startsWith('00') && existing.phone.length === 8))) {
      const conflict = dbObj.customers.find(c => c.phone === ph && c !== existing);
      if (!conflict) { existing.phone = ph; return true; }
    }
    return false;
  }
  let finalPhone = isRealPh ? ph : '';
  if (!finalPhone) {
    do { finalPhone = '00' + Math.floor(100000 + Math.random() * 900000); }
    while (dbObj.customers.some(c => c.phone === finalPhone));
  }
  dbObj.customers.unshift({
    phone: finalPhone,
    name: cleanName,
    pin: String(Math.floor(1000 + Math.random() * 9000)),
    balance: 0,
    totalSpent: 0,
    totalEarned: 0,
    visits: 0,
    stamps: 0,
    notes: '',
    tags: [],
    createdAt: new Date().toISOString()
  });
  return true;
};
if (path === '/api/admin/debts/sync-customers' && request.method === 'POST') {
  let added = 0;
  (db.debts || []).forEach(d => {
    if (_v48EnsureCustomer(db, d.customerName, d.customerPhone)) added++;
  });
  if (added > 0) await saveDB(env, db);
  return json({ ok: true, added });
}
if (path === '/api/admin/debts' && request.method === 'POST') {
  const body = await request.json().catch(() => ({}));
  db.debts = db.debts || [];
  const rate = Number(body.lbpRate || (db.settings && db.settings.lbpRate) || 90000) || 90000;
  const currency = String(body.currency || 'USD').toUpperCase() === 'LBP' ? 'LBP' : 'USD';
  let totalAmount = 0, paidAmount = 0, remainingAmount = 0, totalLbp = null, paidLbp = null, remainingLbp = null, status = 'open';
  if (currency === 'LBP') {
    totalLbp = Math.max(0, Math.round(Number(body.totalLbp ?? 0)));
    paidLbp = Math.max(0, Math.min(totalLbp, Math.round(Number(body.paidLbp ?? 0))));
    remainingLbp = Math.max(0, totalLbp - paidLbp);
    totalAmount = Number((totalLbp / rate).toFixed(2));
    paidAmount = Number((paidLbp / rate).toFixed(2));
    remainingAmount = Number((remainingLbp / rate).toFixed(2));
    status = remainingLbp <= 0 ? 'settled' : 'open';
  } else {
    totalAmount = Math.max(0, Number(body.totalAmount ?? body.totalUsd ?? 0));
    paidAmount = Math.max(0, Math.min(totalAmount, Number(body.paidAmount ?? body.paidUsd ?? 0)));
    remainingAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
    status = remainingAmount <= 0.009 ? 'settled' : 'open';
  }
  let _v150Items = currency === 'USD' ? _v150NormItems(body.items) : [];
  if (currency === 'USD' && _v150Items.length) {
    const _itTot = _v150ItemsTotal(_v150Items);
    if (_itTot > 0) {
      totalAmount = _itTot;
      paidAmount = Math.max(0, Math.min(totalAmount, Number(body.paidAmount ?? body.paidUsd ?? 0)));
      _v150AllocPaid(_v150Items, paidAmount);
      remainingAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
      status = remainingAmount <= 0.009 ? 'settled' : 'open';
    }
  } else if (currency === 'USD' && body.costAmount !== undefined && body.costAmount !== null && body.costAmount !== '') {
    const _cost = Math.max(0, _v150Num(body.costAmount));
    if (totalAmount > 0 && _cost >= 0) {
      _v150Items = [{
        id: 'ITM-' + Date.now(),
        productId: '', name: String(body.title || '').trim() || 'دين', category: 'ديون',
        qty: 1, price: Number(totalAmount.toFixed(2)), costPrice: Number(_cost.toFixed(2)),
        total: Number(totalAmount.toFixed(2)), paidAmount: Number(paidAmount.toFixed(2))
      }];
    }
  }
  const rec = {
    id: 'DBT-' + Date.now() + '-' + Math.floor(100 + Math.random() * 900),
    createdAt: new Date().toISOString(),
    settledAt: status === 'settled' ? todayISO() : '',
    customerName: String(body.customerName || '').trim(),
    customerPhone: body.customerPhone ? normalizePhone(body.customerPhone) : '',
    type: body.type === 'deposit' ? 'deposit' : 'debt',
    title: String(body.title || '').trim() || (body.type === 'deposit' ? '\u0639\u0631\u0628\u0648\u0646' : '\u062f\u064a\u0646 \u0639\u0627\u0645'),
    notes: String(body.notes ?? body.note ?? '').trim(),
    dueDate: String(body.dueDate || '').slice(0, 10),
    currency, lbpRate: rate,
    totalAmount, paidAmount, remainingAmount,
    totalLbp, paidLbp, remainingLbp,
    status,
    items: _v150Items,
    payments: []
  };
  if ((currency === 'LBP' && paidLbp > 0) || (currency === 'USD' && paidAmount > 0)) {
    rec.payments.push({
      id: 'PAY-' + Date.now(),
      date: todayISO(),
      currency,
      amountUsd: paidAmount,
      originalAmount: currency === 'LBP' ? paidLbp : paidAmount,
      lbpRate: rate,
      note: '\u062f\u0641\u0639\u0629 \u0623\u0648\u0644\u0649'
    });
  }
  db.debts.unshift(rec);
  if (_v150Items.length) _v150RecordDebtSales(db, rec, _v150Items);
  _v48EnsureCustomer(db, rec.customerName, rec.customerPhone);
  await saveDB(env, db);
  return json({ ok: true, debt: rec });
}
const _v44PayM = path.match(/^\/api\/admin\/debts\/([^\/]+)\/pay$/);
if (_v44PayM && request.method === 'POST') {
  const body = await request.json().catch(() => ({}));
  const id = decodeURIComponent(_v44PayM[1]);
  const rec = (db.debts || []).find(d => d.id === id);
  if (!rec) return json({ error: '\u0627\u0644\u0633\u062c\u0644 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f' }, 404);
  const rate = Number(body.lbpRate || rec.lbpRate || (db.settings && db.settings.lbpRate) || 90000) || 90000;
  const payCur = String(body.currency || rec.currency || 'USD').toUpperCase() === 'LBP' ? 'LBP' : 'USD';
  const rawAmt = Number(body.originalAmount ?? body.amount ?? body.amountUsd ?? 0);
  if (!(rawAmt > 0)) return json({ error: '\u0645\u0628\u0644\u063a \u063a\u064a\u0631 \u0635\u062d\u064a\u062d' }, 400);
  const dIsLbp = String(rec.currency || 'USD').toUpperCase() === 'LBP';
  const curTotUsd = Number(rec.totalAmount ?? rec.total ?? rec.totalUsd ?? 0);
  const curPaidUsd = Number(rec.paidAmount ?? rec.paid ?? rec.paidUsd ?? 0);
  let addUsd = 0, addLbp = 0;
  if (dIsLbp) {
    if (rec.totalLbp == null) rec.totalLbp = Math.round(curTotUsd * rate);
    if (rec.paidLbp == null) rec.paidLbp = Math.round(curPaidUsd * rate);
    addLbp = payCur === 'LBP' ? Math.round(rawAmt) : Math.round(rawAmt * rate);
    addUsd = Number((addLbp / rate).toFixed(2));
    rec.paidLbp = Math.min(rec.totalLbp, rec.paidLbp + addLbp);
    rec.remainingLbp = Math.max(0, rec.totalLbp - rec.paidLbp);
    rec.totalAmount = Number((rec.totalLbp / rate).toFixed(2));
    rec.paidAmount = Number((rec.paidLbp / rate).toFixed(2));
    rec.remainingAmount = Number((rec.remainingLbp / rate).toFixed(2));
    rec.status = rec.remainingLbp <= 0 ? 'settled' : 'open';
  } else {
    addUsd = payCur === 'USD' ? rawAmt : Number((rawAmt / rate).toFixed(2));
    addLbp = Math.round(addUsd * rate);
    rec.totalAmount = curTotUsd;
    rec.paidAmount = Math.min(curTotUsd, Number((curPaidUsd + addUsd).toFixed(2)));
    rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
    rec.status = rec.remainingAmount <= 0.009 ? 'settled' : 'open';
  }
  if (!dIsLbp && Array.isArray(rec.items) && rec.items.length) {
    _v150AllocPaid(rec.items, addUsd, body.allocations);
    rec.paidAmount = Math.min(rec.totalAmount, _v150ItemsPaid(rec.items));
    rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
    rec.status = rec.remainingAmount <= 0.009 ? 'settled' : 'open';
  }
  if (rec.status === 'settled') rec.settledAt = todayISO();
  if (!Array.isArray(rec.payments)) rec.payments = [];
  rec.payments.unshift({
    id: 'PAY-' + Date.now() + '-' + Math.floor(10 + Math.random() * 89),
    date: todayISO(),
    currency: payCur,
    amountUsd: addUsd,
    originalAmount: payCur === 'LBP' ? Math.round(rawAmt) : Number(rawAmt.toFixed(2)),
    lbpRate: rate,
    allocations: Array.isArray(body.allocations) ? body.allocations : undefined,
    note: String(body.note || '').trim()
  });
  let recPhone = String(rec.customerPhone || rec.phone || '').trim();
  if (!recPhone && Array.isArray(db.customers)) {
    const nm = String(rec.customerName || '').trim().toLowerCase();
    const mc = db.customers.find(c => (rec.customerId && String(c.id) === String(rec.customerId)) || (nm && String(c.name || '').trim().toLowerCase() === nm));
    if (mc && mc.phone) recPhone = String(mc.phone).trim();
  }
  const phNorm = normalizePhone(recPhone);
  const totalOpenUsd = (db.debts || []).filter(d => d && d.status !== 'settled' && !d.settled && Number(d.remainingAmount || 0) > 0.009 && ((phNorm && normalizePhone(d.customerPhone || d.phone) === phNorm) || (!phNorm && String(d.customerName || '').trim() === String(rec.customerName || '').trim()))).reduce((s, d) => s + Math.max(0, Number(d.remainingAmount || 0)), 0);
  if (recPhone && typeof pushNotification === 'function') {
    pushNotification(
      db,
      recPhone,
      rec.status === 'settled' ? ('\u2713 \u062a\u0645 \u062a\u0633\u062f\u064a\u062f \u0627\u0644\u062d\u0633\u0627\u0628 \u0628\u0627\u0644\u0643\u0627\u0645\u0644: ' + (rec.title || '')) : ('\ud83d\udcb5 \u062a\u0645 \u0627\u0633\u062a\u0644\u0627\u0645 \u062f\u0641\u0639\u0629 \u0639\u0644\u0649: ' + (rec.title || '')),
      rec.status === 'settled' ? '\u0634\u0643\u0631\u0627\u064b \u0644\u0643! \u062a\u0645 \u0625\u063a\u0644\u0627\u0642 \u0627\u0644\u062d\u0633\u0627\u0628 \u0628\u0646\u062c\u0627\u062d.' : ('\u062a\u0645 \u062f\u0641\u0639 $' + addUsd.toFixed(2) + ' \u2022 \u0627\u0644\u0645\u062a\u0628\u0642\u064a $' + Number(rec.remainingAmount || 0).toFixed(2)),
      'info'
    );
  }
  let waSent = false;
  const waOn = !(db.settings && db.settings.debtWaEnabled === false);
  if (phNorm && env.WASENDER_TOKEN && waOn) {
    const toWa = phNorm.startsWith('961') ? phNorm : '961' + phNorm.replace(/^0+/, '');
    const defSettled = '\u0634\u0643\u0631\u0627\u064b \u0644\u0643 {\u0627\u0644\u0627\u0633\u0645} \u0648\u0645\u0639\u0648\u0636\u064a\u0646 \ud83e\udd0d\n\u062a\u0645 \u0627\u0633\u062a\u0644\u0627\u0645 \u0645\u0628\u0644\u063a *${\u0627\u0644\u0645\u0628\u0644\u063a}* \u0648\u062a\u0645 \u0633\u062f\u0627\u062f \u0643\u0627\u0645\u0644 \u0627\u0644\u062f\u064a\u0646 \u0628\u0646\u062c\u0627\u062d \u2705\n\u0634\u0643\u0631\u0627\u064b \u0644\u062a\u0639\u0627\u0645\u0644\u0643 \u0645\u0639 \u0631\u064a\u0646\u0627\u0648\u064a \u062a\u0643 \ud83d\udc99';
    const defPartial = '\u0634\u0643\u0631\u0627\u064b \u0644\u0643 {\u0627\u0644\u0627\u0633\u0645} \u0648\u0645\u0639\u0648\u0636\u064a\u0646 \ud83e\udd0d\n\u062a\u0645 \u0627\u0633\u062a\u0644\u0627\u0645 \u062f\u0641\u0639\u0629 \u0628\u0642\u064a\u0645\u0629 *${\u0627\u0644\u0645\u0628\u0644\u063a}* \u0639\u0644\u0649 ({\u0627\u0644\u0628\u064a\u0627\u0646}).\n\ud83d\udccc \u0627\u0644\u0645\u062a\u0628\u0642\u064a: *${\u0627\u0644\u0645\u062a\u0628\u0642\u064a}*';
    const isAllSettled = rec.status === 'settled' && totalOpenUsd <= 0.01;
    let msgWa = isAllSettled
      ? String((db.settings && db.settings.debtSettledTemplate) || defSettled)
      : String((db.settings && db.settings.debtPartialTemplate) || defPartial);
    const remStr = Number(rec.remainingAmount || 0).toFixed(2);
    msgWa = msgWa
      .replace(/\{(\u0627\u0644\u0627\u0633\u0645|name)\}/gi, String(rec.customerName || '').trim())
      .replace(/\{(\u0627\u0644\u0645\u0628\u0644\u063a|amount)\}/gi, addUsd.toFixed(2))
      .replace(/\{(\u0627\u0644\u0645\u062a\u0628\u0642\u064a|remaining)\}/gi, remStr)
      .replace(/\{(\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a_\u0627\u0644\u0645\u062a\u0628\u0642\u064a|totalOpen)\}/gi, totalOpenUsd.toFixed(2))
      .replace(/\{(\u0627\u0644\u0628\u064a\u0627\u0646|title)\}/gi, String(rec.title || '').trim())
      .replace(/\{(\u0627\u0644\u0631\u0627\u0628\u0637|siteUrl)\}/gi, getSiteUrl(env, db));
    try {
      const wr = await fetch('https://www.wasenderapi.com/api/send-message', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + env.WASENDER_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: toWa, text: msgWa })
      });
      waSent = wr.ok;
    } catch (e) {}
  }
  await saveDB(env, db);
  return json({ ok: true, debt: rec, waSent });
}
const _v44IdM = path.match(/^\/api\/admin\/debts\/([^\/]+)$/);
if (_v44IdM && request.method === 'PATCH') {
  const body = await request.json().catch(() => ({}));
  const id = decodeURIComponent(_v44IdM[1]);
  const rec = (db.debts || []).find(d => d.id === id);
  if (!rec) return json({ error: '\u0627\u0644\u0633\u062c\u0644 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f' }, 404);
  const oldName = String(rec.customerName || '').trim().toLowerCase();
  const _itemsSigBefore = JSON.stringify(rec.items || []);
  const _totBefore = Number(rec.totalAmount) || 0;
  const rate = Number(body.lbpRate || rec.lbpRate || (db.settings && db.settings.lbpRate) || 90000) || 90000;
  if (body.customerName != null && String(body.customerName).trim()) rec.customerName = String(body.customerName).trim();
  if (body.customerPhone != null) rec.customerPhone = body.customerPhone ? normalizePhone(body.customerPhone) : '';
  if (body.title != null && String(body.title).trim()) rec.title = String(body.title).trim();
  if (body.notes != null || body.note != null) rec.notes = String(body.notes ?? body.note ?? '').trim();
  if (body.dueDate != null) rec.dueDate = String(body.dueDate || '').slice(0, 10);
  if (body.currency) rec.currency = String(body.currency).toUpperCase() === 'LBP' ? 'LBP' : 'USD';
  rec.lbpRate = rate;
  if (String(rec.currency || 'USD').toUpperCase() === 'LBP') {
    rec.totalLbp = Math.max(0, Math.round(Number(body.totalLbp ?? rec.totalLbp ?? 0)));
    rec.paidLbp = Math.max(0, Math.min(rec.totalLbp, Math.round(Number(body.paidLbp ?? rec.paidLbp ?? 0))));
    rec.remainingLbp = Math.max(0, rec.totalLbp - rec.paidLbp);
    rec.totalAmount = Number((rec.totalLbp / rate).toFixed(2));
    rec.paidAmount = Number((rec.paidLbp / rate).toFixed(2));
    rec.remainingAmount = Number((rec.remainingLbp / rate).toFixed(2));
    rec.status = rec.remainingLbp <= 0 ? 'settled' : 'open';
  } else {
    rec.totalAmount = Math.max(0, Number(body.totalAmount ?? rec.totalAmount ?? 0));
    rec.paidAmount = Math.max(0, Math.min(rec.totalAmount, Number(body.paidAmount ?? rec.paidAmount ?? 0)));
    rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
    rec.totalLbp = null;
    rec.paidLbp = null;
    rec.remainingLbp = null;
    rec.status = rec.remainingAmount <= 0.009 ? 'settled' : 'open';
  }
  if (String(rec.currency || 'USD').toUpperCase() === 'LBP') {
    rec.items = [];
  } else {
    const _bodyPaid = body.paidAmount !== undefined ? Math.max(0, _v150Num(body.paidAmount)) : null;
    if (Array.isArray(body.items)) {
      const its = _v150NormItems(body.items);
      if (its.length) {
        const newTot = _v150ItemsTotal(its);
        rec.items = its;
        rec.totalAmount = newTot;
        its.forEach(i => { i.paidAmount = Math.min(i.total, _v150Num(i.paidAmount)); });
        if (_bodyPaid !== null && Math.abs(_v150ItemsPaid(its) - Math.min(newTot, _bodyPaid)) > 0.01) {
          its.forEach(i => { i.paidAmount = 0; });
          _v150AllocPaid(its, _bodyPaid);
        } else if (_bodyPaid === null && _v150ItemsPaid(its) <= 0.001 && Number(rec.paidAmount) > 0.001) {
          _v150AllocPaid(its, Number(rec.paidAmount));
        }
        rec.paidAmount = Math.min(rec.totalAmount, _v150ItemsPaid(its));
        rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
        rec.status = rec.remainingAmount <= 0.009 ? 'settled' : 'open';
      }
    } else if (body.costAmount !== undefined && body.costAmount !== null && body.costAmount !== '') {
      const _cost = Math.max(0, _v150Num(body.costAmount));
      if (Array.isArray(rec.items) && rec.items.length === 1 && Number(rec.items[0].qty) === 1) {
        rec.items[0].costPrice = Number(_cost.toFixed(2));
        rec.items[0].total = Number((Number(rec.totalAmount) || 0).toFixed(2));
        rec.items[0].price = rec.items[0].total;
        rec.items[0].paidAmount = Math.min(rec.items[0].total, Number(rec.paidAmount) || 0);
      } else {
        rec.items = [{
          id: 'ITM-' + Date.now(), productId: '',
          name: rec.title || 'دين', category: 'ديون',
          qty: 1, price: Number((Number(rec.totalAmount) || 0).toFixed(2)),
          costPrice: Number(_cost.toFixed(2)),
          total: Number((Number(rec.totalAmount) || 0).toFixed(2)),
          paidAmount: Number(Math.min(Number(rec.totalAmount) || 0, Number(rec.paidAmount) || 0).toFixed(2))
        }];
      }
    } else if (Array.isArray(rec.items) && rec.items.length && body.totalAmount !== undefined) {
      const oldTot = _v150ItemsTotal(rec.items) || 1;
      const newTot = Math.max(0, _v150Num(body.totalAmount));
      if (Math.abs(oldTot - newTot) > 0.005) {
        const factor = newTot / oldTot;
        rec.items.forEach(i => {
          i.price = Number(((_v150Num(i.price)) * factor).toFixed(2));
          i.total = Number((i.price * Math.max(1, _v150Num(i.qty) || 1)).toFixed(2));
          i.paidAmount = Math.min(i.total, Number(((_v150Num(i.paidAmount)) * factor).toFixed(2)));
        });
        rec.totalAmount = _v150ItemsTotal(rec.items);
        rec.paidAmount = Math.min(rec.totalAmount, _v150ItemsPaid(rec.items));
        rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
        rec.status = rec.remainingAmount <= 0.009 ? 'settled' : 'open';
      }
    }
  }
  rec.settledAt = rec.status === 'settled' ? (rec.settledAt || todayISO()) : '';
  if (JSON.stringify(rec.items || []) !== _itemsSigBefore || Math.abs((Number(rec.totalAmount) || 0) - _totBefore) > 0.005) {
    _v150DropDebtSales(db, rec.id);
    if (String(rec.currency || 'USD').toUpperCase() !== 'LBP' && Array.isArray(rec.items) && rec.items.length) {
      _v150RecordDebtSales(db, rec, rec.items);
    }
  }
  if (body.applyPhoneToAll && rec.customerPhone) {
    (db.debts || []).forEach(x => {
      const xn = String(x.customerName || '').trim().toLowerCase();
      if (xn === oldName || xn === String(rec.customerName || '').trim().toLowerCase()) {
        x.customerPhone = rec.customerPhone;
      }
    });
  }
  _v48EnsureCustomer(db, rec.customerName, rec.customerPhone);
  await saveDB(env, db);
  return json({ ok: true, debt: rec });
}
if (_v44IdM && request.method === 'DELETE') {
  const id = decodeURIComponent(_v44IdM[1]);
  db.debts = (db.debts || []).filter(d => d.id !== id);
  _v150DropDebtSales(db, id);
  await saveDB(env, db);
  return json({ ok: true });
}
// ===== v150: Backfill/recalculate profit ledger for past operations =====
if (path === '/api/admin/profit/backfill' && request.method === 'POST') {
  db.sales = db.sales || [];
  db.debts = db.debts || [];
  let debtsFixed = 0, costsFixed = 0, debtSalesCreated = 0;
  for (const rec of db.debts) {
    if (String(rec.currency || 'USD').toUpperCase() === 'LBP') continue;
    const tot = Number(rec.totalAmount) || 0;
    if (tot <= 0) continue;
    let itemsChanged = false;
    if (!Array.isArray(rec.items) || !rec.items.length) {
      const p = _v150FindProduct(db, { name: rec.title });
      const cost = p ? Math.max(0, _v150Num(p.costPrice)) : 0;
      const paid = Math.min(tot, Number(rec.paidAmount) || 0);
      rec.items = [{
        id: 'ITM-' + rec.id, productId: p ? p.id : '',
        name: rec.title || 'دين', category: (p && p.category) || 'ديون',
        qty: 1, price: Number(tot.toFixed(2)), costPrice: Number(cost.toFixed(2)),
        total: Number(tot.toFixed(2)), paidAmount: Number(paid.toFixed(2))
      }];
      debtsFixed++;
      itemsChanged = true;
    } else {
      for (const it of rec.items) {
        if (_v150Num(it.costPrice) > 0) continue;
        const p = _v150FindProduct(db, it);
        if (p && _v150Num(p.costPrice) > 0) {
          it.costPrice = Number(_v150Num(p.costPrice).toFixed(2));
          itemsChanged = true;
          costsFixed++;
        }
      }
    }
    const hasSales = db.sales.some(s => String(s.debtId || '') === String(rec.id));
    if (!hasSales) {
      const before = db.sales.length;
      _v150RecordDebtSales(db, rec, rec.items);
      debtSalesCreated += db.sales.length - before;
    } else if (itemsChanged && String(rec.currency || 'USD').toUpperCase() !== 'LBP') {
      _v150DropDebtSales(db, rec.id);
      const before = db.sales.length;
      _v150RecordDebtSales(db, rec, rec.items);
      debtSalesCreated += db.sales.length - before;
    }
  }
  for (const s of db.sales) {
    if (_v150Num(s.unitCost) > 0) continue;
    const p = _v150FindProduct(db, { productId: s.productId, name: s.name });
    if (!p || !(_v150Num(p.costPrice) > 0)) continue;
    const qty = Math.max(1, _v150Num(s.qty) || 1);
    s.unitCost = _v150Num(p.costPrice);
    s.totalCost = Number((s.unitCost * qty).toFixed(2));
    s.profit = Number(((_v150Num(s.totalSale) || 0) - s.totalCost).toFixed(2));
    s.costSource = 'product-backfill';
    costsFixed++;
  }
  await saveDB(env, db);
  return json({ ok: true, debtsFixed, debtSalesCreated, costsFixed });
}
// === V41_DEBTS_END ===
        if (request.method === 'POST' && path === '/api/admin/debts') {
          const body = await request.json().catch(() => ({}));
          const phone = normalizePhone(body.customerPhone);
          const cust = db.customers.find(c => c.phone === phone);
          const customerName = cust ? cust.name : String(body.customerName || phone).trim();
          const title = String(body.title || '').trim();
          const type = body.type === 'deposit' ? 'deposit' : 'debt';
          const totalAmount = Math.max(0, Number(body.totalAmount) || 0);
          const paidAmount = Math.max(0, Math.min(totalAmount, Number(body.paidAmount) || 0));
          const remainingAmount = Number((totalAmount - paidAmount).toFixed(2));
          if (!customerName || !title || totalAmount <= 0) return json({ error: 'يرجى إدخال اسم الزبون والبيان والمبلغ الإجمالي' }, 400);

          const rec = {
            id: 'DBT-' + Math.floor(1000 + Math.random() * 9000),
            customerPhone: phone,
            customerName,
            type,
            title,
            totalAmount: Number(totalAmount.toFixed(2)),
            paidAmount: Number(paidAmount.toFixed(2)),
            remainingAmount,
            dueDate: String(body.dueDate || '').slice(0, 10),
            notes: String(body.notes || '').trim(),
            status: remainingAmount <= 0 ? 'settled' : 'open',
            createdAt: new Date().toISOString(),
            settledAt: remainingAmount <= 0 ? todayISO() : '',
            currency: body.currency === 'LBP' ? 'LBP' : 'USD',
            lbpRate: Number(body.lbpRate) || Number(db.settings?.lbpRate) || 90000,
            payments: paidAmount > 0 ? [{ id: 'PAY-' + Date.now(), date: todayISO(), amountUsd: paidAmount, currency: body.currency === 'LBP' ? 'LBP' : 'USD', originalAmount: Number(body.paidOriginal) || paidAmount, lbpRate: Number(body.lbpRate) || Number(db.settings?.lbpRate) || 90000, note: '\u062f\u0641\u0639\u0629 \u0623\u0648\u0644\u0649' }] : [],
          };
          db.debts.unshift(rec);
          db.debts = db.debts.slice(0, 300);
          if (phone && remainingAmount > 0) {
            pushNotification(
              db,
              phone,
              type === 'deposit' ? `📝 تم تسجيل عربون: ${title}` : `📒 تم تسجيل حساب مفتوح: ${title}`,
              `الإجمالي $${rec.totalAmount} • المدفوع $${rec.paidAmount} • المتبقي $${rec.remainingAmount}`,
              'info'
            );
          }
          await saveDB(env, db);
          return json({ ok: true, debt: rec });
        }

        if (request.method === 'POST' && path.startsWith('/api/admin/debts/') && path.endsWith('/pay')) {
          const id = decodeURIComponent(path.replace('/api/admin/debts/', '').replace('/pay', ''));
          const body = await request.json().catch(() => ({}));
          const rec = db.debts.find(d => d.id === id);
          if (!rec) return json({ error: 'السجل غير موجود' }, 404);
          const payAmt = Math.max(0, Number(body.amount) || 0);
          if (payAmt <= 0) return json({ error: 'يرجى إدخال مبلغ دفعة صحيح' }, 400);
          rec.paidAmount = Number(Math.min(rec.totalAmount, (Number(rec.paidAmount) || 0) + payAmt).toFixed(2));
          rec.remainingAmount = Math.max(0, Number((rec.totalAmount - rec.paidAmount).toFixed(2)));
          if (!Array.isArray(rec.payments)) rec.payments = [];
          rec.payments.unshift({ id: 'PAY-' + Date.now(), date: todayISO(), amountUsd: Number(payAmt.toFixed(2)), currency: body.currency === 'LBP' ? 'LBP' : 'USD', originalAmount: Number(body.originalAmount) || Number(payAmt.toFixed(2)), lbpRate: Number(body.lbpRate) || Number(db.settings?.lbpRate) || 90000, note: String(body.note || '').trim() });
          if (rec.remainingAmount <= 0) {
            rec.status = 'settled';
            rec.settledAt = todayISO();
          }
          if (rec.customerPhone) {
            pushNotification(
              db,
              rec.customerPhone,
              rec.status === 'settled' ? `✓ تم تسديد الحساب بالكامل: ${rec.title}` : `💵 تم استلام دفعة على: ${rec.title}`,
              rec.status === 'settled'
                ? 'شكراً لك! تم إغلاق الحساب بنجاح.'
                : `تم دفع $${payAmt.toFixed(2)} • المتبقي الآن $${rec.remainingAmount.toFixed(2)}`,
              'info'
            );
          }
          await saveDB(env, db);
          return json({ ok: true, debt: rec });
        }

        if (request.method === 'PATCH' && path.startsWith('/api/admin/debts/')) {
          const id = decodeURIComponent(path.replace('/api/admin/debts/', ''));
          const body = await request.json().catch(() => ({}));
          const rec = db.debts.find(d => d.id === id);
          if (!rec) return json({ error: '\u0627\u0644\u0633\u062c\u0644 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f' }, 404);
          const oldName = String(rec.customerName || '').trim().toLowerCase();
          if (body.customerName !== undefined && String(body.customerName).trim()) rec.customerName = String(body.customerName).trim();
          if (body.customerPhone !== undefined) rec.customerPhone = normalizePhone(body.customerPhone);
          if (body.title !== undefined && String(body.title).trim()) rec.title = String(body.title).trim();
          if (body.type !== undefined) rec.type = body.type === 'deposit' ? 'deposit' : 'debt';
          if (body.dueDate !== undefined) rec.dueDate = String(body.dueDate || '').slice(0, 10);
          if (body.notes !== undefined) rec.notes = String(body.notes || '').trim();
          if (body.totalAmount !== undefined && Number(body.totalAmount) > 0) {
            rec.totalAmount = Number(Number(body.totalAmount).toFixed(2));
            rec.remainingAmount = Math.max(0, Number((rec.totalAmount - (Number(rec.paidAmount) || 0)).toFixed(2)));
            rec.status = rec.remainingAmount <= 0 ? 'settled' : 'open';
            if (rec.status === 'settled' && !rec.settledAt) rec.settledAt = todayISO();
          }
          if (body.applyPhoneToAll && rec.customerPhone && oldName) {
            db.debts.forEach(d => {
              if (String(d.customerName || '').trim().toLowerCase() === oldName && !d.customerPhone) {
                d.customerPhone = rec.customerPhone;
              }
            });
          }
          await saveDB(env, db);
          return json({ ok: true, debt: rec });
        }

        if (request.method === 'DELETE' && path.startsWith('/api/admin/debts/')) {
          const id = decodeURIComponent(path.replace('/api/admin/debts/', ''));
          db.debts = db.debts.filter(d => d.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Stamp Card: +1 Stamp or Redeem Reward
        if (request.method === 'POST' && path.startsWith('/api/admin/customers/') && path.endsWith('/stamp')) {
          const phone = normalizePhone(decodeURIComponent(path.replace('/api/admin/customers/', '').replace('/stamp', '')));
          const body = await request.json().catch(() => ({}));
          const cust = db.customers.find(c => c.phone === phone);
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);
          const stCfg = db.settings.stamps || { target: 5, rewardText: 'هدية خاصة' };
          const target = Math.max(2, Number(stCfg.target) || 5);
          if (body.redeem) {
            if ((Number(cust.stamps) || 0) < target) return json({ error: 'الأختام لم تكتمل بعد' }, 400);
            cust.stamps = Math.max(0, (Number(cust.stamps) || 0) - target);
            pushNotification(db, phone, '🎁 تم صرف هدية كارت الأختام!', `ألف مبروك! تم تسليمك: ${stCfg.rewardText} — أختامك المتبقية: ${cust.stamps}/${target}`, 'promo');
          } else {
            const delta = Math.max(1, Number(body.delta) || 1);
            cust.stamps = (Number(cust.stamps) || 0) + delta;
            const rem = Math.max(0, target - cust.stamps);
            if (rem === 0) {
              pushNotification(db, phone, '🎉 مبروك! كارت الأختام اكتمل!', `وصلت ${cust.stamps}/${target} أختام — هديتك (${stCfg.rewardText}) جاهزة في المحل!`, 'promo');
            } else {
              pushNotification(db, phone, `⭐ ختم جديد (+${delta}) على بطاقتك!`, `أختامك الآن ${cust.stamps}/${target} — فاضل ${rem} فقط على (${stCfg.rewardText})!`, 'cashback');
            }
          }
          await saveDB(env, db);
          return json({ ok: true, stamps: cust.stamps });
        }

        // Segment Campaign Notification
        if (request.method === 'POST' && path === '/api/admin/notifications/segment') {
          const body = await request.json().catch(() => ({}));
          const phones = Array.isArray(body.phones) ? body.phones.map(normalizePhone).filter(Boolean) : [];
          const title = String(body.title || '').trim();
          const tpl = String(body.body || '').trim();
          if (!phones.length || !title || !tpl) return json({ error: 'أكمل بيانات الحملة' }, 400);
          let sent = 0;
          phones.forEach(ph => {
            const c = db.customers.find(x => x.phone === ph);
            const txt = tpl.replace(/\{name\}/g, c ? c.name : 'عميلنا العزيز');
            pushNotification(db, ph, title, txt, 'promo');
            sent += 1;
          });
          await saveDB(env, db);
          return json({ ok: true, sent });
        }

        // Reviews Moderation
        if (path.startsWith('/api/admin/reviews/')) {
          const id = decodeURIComponent(path.replace('/api/admin/reviews/', ''));
          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            const rev = db.reviews.find(r => r.id === id);
            if (!rev) return json({ error: 'التقييم غير موجود' }, 404);
            rev.approved = Boolean(body.approved);
            await saveDB(env, db);
            return json({ ok: true, review: rev });
          }
          if (request.method === 'DELETE') {
            db.reviews = db.reviews.filter(r => r.id !== id);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Repair Portfolio Gallery
        if (request.method === 'POST' && path === '/api/admin/gallery') {
          const body = await request.json().catch(() => ({}));
          const title = String(body.title || '').trim();
          const image = String(body.image || '').trim();
          if (!title || !image) return json({ error: 'أدخل عنواناً وصورة للعمل' }, 400);
          const item = { id: 'GAL-' + Date.now(), title, caption: String(body.caption || '').trim(), image, date: todayISO() };
          db.gallery.unshift(item);
          db.gallery = db.gallery.slice(0, 30);
          await saveDB(env, db);
          return json({ ok: true, item });
        }
        if (request.method === 'DELETE' && path.startsWith('/api/admin/gallery/')) {
          const id = decodeURIComponent(path.replace('/api/admin/gallery/', ''));
          db.gallery = db.gallery.filter(g => g.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Ready-Made Bundles
        if (request.method === 'POST' && path === '/api/admin/bundles') {
          const body = await request.json().catch(() => ({}));
          const name = String(body.name || '').trim();
          const price = Math.max(0, Number(body.price) || 0);
          if (!name || price <= 0) return json({ error: 'أدخل اسم وسعر الباقة' }, 400);
          const b = {
            id: 'BND-' + Date.now(),
            name,
            itemsText: String(body.itemsText || '').trim(),
            price,
            oldPrice: Math.max(0, Number(body.oldPrice) || 0),
            cashback: Math.max(0, Number(body.cashback) || 0),
            active: true,
          };
          db.bundles.unshift(b);
          await saveDB(env, db);
          return json({ ok: true, bundle: b });
        }
        if (request.method === 'DELETE' && path.startsWith('/api/admin/bundles/')) {
          const id = decodeURIComponent(path.replace('/api/admin/bundles/', ''));
          db.bundles = db.bundles.filter(b => b.id !== id);
          await saveDB(env, db);
          return json({ ok: true });
        }

        // Broadcast or Targeted Notification
        if (request.method === 'POST' && path === '/api/admin/notifications') {
          const body = await request.json().catch(() => ({}));
          const title = String(body.title || '').trim();
          const msg = String(body.body || '').trim();
          const target = body.target && body.target !== 'ALL' ? normalizePhone(body.target) : 'ALL';
          if (!title || !msg) return json({ error: 'يرجى إدخال عنوان ونص الإشعار' }, 400);
          pushNotification(db, target, title, msg, 'promo');
          await saveDB(env, db);
          return json({ ok: true });
        }
      }

      return json({ error: 'Endpoint not found' }, 404);
    } catch (err) {
      return json({ error: err.message || 'Server error' }, 500);
    }
  },
  async scheduled(event, env, ctx) {
    if (!env.RINAWI_KV) return;
    const db = await loadDB(env);
    await runSubRenewalReminders(env, db, false);
  },
};

// RINAWI_V110_WORKER_START
function __v110NormPhone(p){ const d = String(p||'').replace(/\D/g,''); return d.length>8 ? d.slice(-8) : d; }
function __v110CheckActiveUshare(db, subInput){
  const list = Array.isArray(db && db.ushare) ? db.ushare : [];
  const np = __v110NormPhone(subInput.customerPhone || subInput.phone);
  const cid = String(subInput.customerId || '').trim();
  const today = new Date(); today.setHours(0,0,0,0);
  return list.find(s => {
    if (!s || s.cancelled || s.active === false) return false;
    const end = new Date(s.endDate || s.expiresAt || 0); end.setHours(0,0,0,0);
    if (isNaN(end.getTime()) || Math.floor((end - today)/86400000) <= 0) return false;
    if (cid && s.customerId && String(s.customerId) === cid) return true;
    if (np && __v110NormPhone(s.customerPhone || s.phone) === np) return true;
    return false;
  });
}
// RINAWI_V110_WORKER_END
