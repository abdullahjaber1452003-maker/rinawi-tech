/**
 * Rinawi Tech — Cloudflare Worker Backend (KV)
 * --------------------------------------------
 * Bindings required in Cloudflare Dashboard -> Worker -> Settings:
 *   1) KV Namespace Binding:
 *      Variable name: RINAWI_KV
 *   2) Environment Variable / Secret:
 *      Variable name: ADMIN_PIN   (e.g. 4829 or any secret PIN you choose)
 */

const DB_KEY = 'rinawi_db_v1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Pin, X-Session-Token',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d]/g, '').trim();
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function createInitialDB() {
  return {
    settings: {
      shopName: 'Rinawi Tech',
      whatsappNumber: '96171906604',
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
        status: 'متوفر',
        cashback: 15,
        image: 'assets/phones.jpg',
      },
      {
        id: 'PRD-2',
        name: 'iPhone 13 Pro 128GB (بطارية 91% نظافة وكالة)',
        category: 'مستعملة نظيفة',
        price: 465,
        status: 'متوفر',
        cashback: 8,
        image: 'assets/phones.jpg',
      },
      {
        id: 'PRD-3',
        name: 'طقم شاحن سريع GaN 65W + كابل USB-C قماشي',
        category: 'إكسسوارات',
        price: 28,
        status: 'متوفر',
        cashback: 1.5,
        image: 'assets/accessories.jpg',
      },
      {
        id: 'PRD-4',
        name: 'تبديل شاشة OLED أصلية مع تركيب وفحص شامل',
        category: 'صيانة وشاشات',
        price: 95,
        status: 'متوفر',
        cashback: 3,
        image: 'assets/repair.jpg',
      },
    ],
    repairs: [],
    warranties: [],
    transactions: [],
  };
}

async function loadDB(env) {
  const raw = await env.RINAWI_KV.get(DB_KEY);
  if (!raw) {
    const fresh = createInitialDB();
    await env.RINAWI_KV.put(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return createInitialDB();
  }
}

async function saveDB(env, db) {
  await env.RINAWI_KV.put(DB_KEY, JSON.stringify(db));
}

function isAdmin(request, env) {
  const expected = String(env.ADMIN_PIN || '1234').trim();
  const provided = String(request.headers.get('X-Admin-Pin') || '').trim();
  return provided.length > 0 && provided === expected;
}

function sanitizeCustomerForClient(c) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    balance: Number(c.balance) || 0,
    referralCode: c.referralCode,
    joinedAt: c.joinedAt,
  };
}

function buildCustomerBundle(db, customer) {
  return {
    settings: db.settings,
    products: db.products,
    customer: sanitizeCustomerForClient(customer),
    repairs: db.repairs.filter(r => r.customerPhone === customer.phone),
    warranties: db.warranties.filter(w => w.customerPhone === customer.phone),
    transactions: db.transactions.filter(t => t.customerPhone === customer.phone),
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (!env.RINAWI_KV) {
      return json({ error: 'RINAWI_KV binding is missing in Cloudflare Worker settings' }, 500);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // 1) Public catalog & banner
      if (request.method === 'GET' && path === '/api/public') {
        const db = await loadDB(env);
        return json({ settings: db.settings, products: db.products });
      }

      // 2) Customer login / first-time registration (Phone + 4-digit PIN)
      if (request.method === 'POST' && path === '/api/customer/auth') {
        const body = await request.json().catch(() => ({}));
        const phone = normalizePhone(body.phone);
        const pin = String(body.pin || '').trim();
        const name = String(body.name || '').trim();

        if (phone.length < 6) {
          return json({ error: 'يرجى إدخال رقم هاتف صحيح' }, 400);
        }
        if (pin.length < 4) {
          return json({ error: 'يرجى إدخال رمز سري من 4 أرقام على الأقل' }, 400);
        }

        const db = await loadDB(env);
        let customer = db.customers.find(c => c.phone === phone);

        if (customer) {
          // If admin added customer before they chose a PIN, set PIN now
          if (!customer.pin) {
            customer.pin = pin;
          } else if (customer.pin !== pin) {
            return json({ error: 'الرمز السري غير صحيح لهذا الرقم' }, 401);
          }
          if (!customer.sessionToken) {
            customer.sessionToken = randomToken();
          }
          await saveDB(env, db);
          return json({
            ok: true,
            sessionToken: customer.sessionToken,
            ...buildCustomerBundle(db, customer),
          });
        }

        // New customer: ask for name if missing
        if (!name) {
          return json({ needName: true, message: 'رقم جديد! أدخل اسمك لتفعيل كارتك واستلام هدية $1' }, 200);
        }

        customer = {
          id: 'CUST-' + Math.floor(1000 + Math.random() * 9000),
          name,
          phone,
          pin,
          balance: 1.0,
          referralCode: 'RTP-' + phone.slice(-4) + Math.floor(10 + Math.random() * 89),
          joinedAt: todayISO(),
          sessionToken: randomToken(),
        };
        db.customers.unshift(customer);
        db.transactions.unshift({
          id: 'TX-' + Date.now(),
          customerPhone: phone,
          type: 'earn',
          title: 'هدية ترحيب بانضمامك إلى Rinawi Tech',
          invoiceAmount: 0,
          creditDelta: 1.0,
          date: todayISO(),
        });
        await saveDB(env, db);

        return json({
          ok: true,
          isNew: true,
          sessionToken: customer.sessionToken,
          ...buildCustomerBundle(db, customer),
        });
      }

      // 3) Persistent customer auto-sync using saved session token
      if (request.method === 'GET' && path === '/api/customer/me') {
        const token = String(request.headers.get('X-Session-Token') || '').trim();
        const phone = normalizePhone(url.searchParams.get('phone'));
        if (!token || !phone) {
          return json({ error: 'جلسة الدخول مفقودة' }, 401);
        }
        const db = await loadDB(env);
        const customer = db.customers.find(c => c.phone === phone && c.sessionToken === token);
        if (!customer) {
          return json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً' }, 401);
        }
        return json({ ok: true, ...buildCustomerBundle(db, customer) });
      }

      // ================= ADMIN ENDPOINTS =================
      if (path.startsWith('/api/admin')) {
        if (!isAdmin(request, env)) {
          return json({ error: 'رمز الإدارة غير صحيح' }, 401);
        }

        if (request.method === 'POST' && path === '/api/admin/verify') {
          return json({ ok: true });
        }

        const db = await loadDB(env);

        if (request.method === 'GET' && path === '/api/admin/state') {
          return json({
            settings: db.settings,
            customers: db.customers.map(sanitizeCustomerForClient),
            products: db.products,
            repairs: db.repairs,
            warranties: db.warranties,
            transactions: db.transactions,
          });
        }

        // Update banner & WhatsApp settings
        if (request.method === 'PUT' && path === '/api/admin/settings') {
          const body = await request.json().catch(() => ({}));
          if (body.whatsappNumber !== undefined) {
            db.settings.whatsappNumber = normalizePhone(body.whatsappNumber) || '96171906604';
          }
          if (body.banner) {
            db.settings.banner = {
              active: Boolean(body.banner.active),
              text: String(body.banner.text || '').trim(),
              theme: String(body.banner.theme || 'violet'),
            };
          }
          await saveDB(env, db);
          return json({ ok: true, settings: db.settings });
        }

        // Add new customer (+ $1 welcome gift)
        if (request.method === 'POST' && path === '/api/admin/customers') {
          const body = await request.json().catch(() => ({}));
          const name = String(body.name || '').trim();
          const phone = normalizePhone(body.phone);
          if (!name || phone.length < 6) {
            return json({ error: 'الاسم أو رقم الهاتف غير صحيح' }, 400);
          }
          if (db.customers.some(c => c.phone === phone)) {
            return json({ error: 'هذا الرقم مسجل مسبقاً' }, 409);
          }
          const customer = {
            id: 'CUST-' + Math.floor(1000 + Math.random() * 9000),
            name,
            phone,
            pin: '', // Customer sets their PIN on first login
            balance: 1.0,
            referralCode: 'RTP-' + phone.slice(-4) + Math.floor(10 + Math.random() * 89),
            joinedAt: todayISO(),
            sessionToken: randomToken(),
          };
          db.customers.unshift(customer);
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: phone,
            type: 'earn',
            title: 'هدية ترحيب بانضمامك إلى Rinawi Tech',
            invoiceAmount: 0,
            creditDelta: 1.0,
            date: todayISO(),
          });
          await saveDB(env, db);
          return json({ ok: true, customer: sanitizeCustomerForClient(customer) });
        }

        // Record invoice & add cashback
        if (request.method === 'POST' && path === '/api/admin/invoices') {
          const body = await request.json().catch(() => ({}));
          const phone = normalizePhone(body.phone);
          const amount = Number(body.amount) || 0;
          const mode = body.mode === 'fixed' ? 'fixed' : 'percent3';
          const fixedCredit = Number(body.fixedCredit) || 0;
          const title = String(body.title || '').trim() || (mode === 'fixed' ? 'شراء جهاز (كاش باك ثابت)' : 'إكسسوارات / صيانة (كاش باك 3%)');

          const cust = db.customers.find(c => c.phone === phone);
          if (!cust) return json({ error: 'الزبون غير موجود' }, 404);

          const credit = mode === 'fixed'
            ? Math.max(0, Number(fixedCredit.toFixed(2)))
            : Math.max(0, Number((amount * 0.03).toFixed(2)));

          cust.balance = Number(((Number(cust.balance) || 0) + credit).toFixed(2));
          db.transactions.unshift({
            id: 'TX-' + Date.now(),
            customerPhone: phone,
            type: 'earn',
            title,
            invoiceAmount: amount,
            creditDelta: credit,
            date: todayISO(),
          });
          await saveDB(env, db);
          return json({ ok: true, credit, balance: cust.balance });
        }

        // Redeem / deduct balance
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

        // Products: Add
        if (request.method === 'POST' && path === '/api/admin/products') {
          const body = await request.json().catch(() => ({}));
          const prod = {
            id: 'PRD-' + Date.now(),
            name: String(body.name || '').trim(),
            category: String(body.category || 'موبايلات جديدة'),
            price: Number(body.price) || 0,
            cashback: Number(body.cashback) || 0,
            status: String(body.status || 'متوفر'),
            image: String(body.image || 'assets/phones.jpg'),
          };
          if (!prod.name || prod.price <= 0) {
            return json({ error: 'يرجى إدخال اسم وسعر صحيح للمنتج' }, 400);
          }
          db.products.unshift(prod);
          await saveDB(env, db);
          return json({ ok: true, product: prod });
        }

        // Products: Update or Delete
        if (path.startsWith('/api/admin/products/')) {
          const id = decodeURIComponent(path.replace('/api/admin/products/', ''));
          if (request.method === 'PATCH') {
            const body = await request.json().catch(() => ({}));
            const prod = db.products.find(p => p.id === id);
            if (!prod) return json({ error: 'المنتج غير موجود' }, 404);
            if (body.price !== undefined && Number(body.price) > 0) prod.price = Number(body.price);
            if (body.status !== undefined) prod.status = String(body.status);
            if (body.cashback !== undefined) prod.cashback = Number(body.cashback) || 0;
            await saveDB(env, db);
            return json({ ok: true, product: prod });
          }
          if (request.method === 'DELETE') {
            db.products = db.products.filter(p => p.id !== id);
            await saveDB(env, db);
            return json({ ok: true });
          }
        }

        // Repairs: Add
        if (request.method === 'POST' && path === '/api/admin/repairs') {
          const body = await request.json().catch(() => ({}));
          const rep = {
            id: 'REP-' + Math.floor(500 + Math.random() * 9499),
            customerPhone: normalizePhone(body.customerPhone),
            deviceName: String(body.deviceName || '').trim(),
            issue: String(body.issue || '').trim(),
            stageIndex: 0,
            estimatedCost: Number(body.estimatedCost) || 0,
            receivedAt: todayISO(),
            notes: String(body.notes || '').trim(),
          };
          if (!rep.customerPhone || !rep.deviceName) {
            return json({ error: 'بيانات الصيانة غير مكتملة' }, 400);
          }
          db.repairs.unshift(rep);
          await saveDB(env, db);
          return json({ ok: true, repair: rep });
        }

        // Repairs: Update stage
        if (request.method === 'PATCH' && path.startsWith('/api/admin/repairs/')) {
          const id = decodeURIComponent(path.replace('/api/admin/repairs/', ''));
          const body = await request.json().catch(() => ({}));
          const rep = db.repairs.find(r => r.id === id);
          if (!rep) return json({ error: 'تذكرة الصيانة غير موجودة' }, 404);
          const idx = Number(body.stageIndex);
          if (idx >= 0 && idx <= 3) rep.stageIndex = idx;
          if (body.notes !== undefined) rep.notes = String(body.notes).trim();
          await saveDB(env, db);
          return json({ ok: true, repair: rep });
        }

        // Warranties: Issue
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
          if (!wrn.customerPhone || !wrn.itemName || !wrn.imei) {
            return json({ error: 'بيانات الكفالة غير مكتملة' }, 400);
          }
          db.warranties.unshift(wrn);
          await saveDB(env, db);
          return json({ ok: true, warranty: wrn });
        }
      }

      return json({ error: 'Endpoint not found' }, 404);
    } catch (err) {
      return json({ error: err.message || 'Server error' }, 500);
    }
  },
};
