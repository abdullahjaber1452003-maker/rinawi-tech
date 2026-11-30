# دليل تشغيل وربط موقع Rinawi Tech بـ Cloudflare + GitHub Pages

## 1. إعداد Cloudflare Worker + KV (القاعدة السحابية)
1. افتح لوحة **Cloudflare Dashboard** → **Storage & Databases** → **KV** → أنشئ Namespace جديد باسم `RINAWI_KV`.
2. اذهب إلى **Workers & Pages** → **Create Worker** (مثلاً باسم `rinawi-api`).
3. الصق محتوى ملف `worker.js` كاملاً واضغط **Deploy**.
4. من إعدادات الـ Worker → **Settings**:
   - في **Bindings**: اربط الـ KV Namespace باسم المتغير `RINAWI_KV`.
   - في **Variables and Secrets**: أضف متغير سري باسم `ADMIN_PIN` وضع فيه رمز الدخول الخاص بك للوحة الإدارة (مثلاً `4829`).
5. انسخ رابط الـ Worker (مثلاً `https://rinawi-api.xxxx.workers.dev`).

## 2. ربط الموقع بالـ Worker
1. افتح ملف `config.js` وضع رابط الـ Worker داخل `API_BASE`:
   ```js
   window.RINAWI_CONFIG = {
     API_BASE: 'https://rinawi-api.xxxx.workers.dev',
     SHOP_NAME: 'Rinawi Tech',
     DEFAULT_WHATSAPP: '96171906604'
   };
   ```

## 3. النشر على GitHub Pages وربط الدومين
1. ارفع جميع ملفات هذا المجلد (ما عدا `worker.js` ليس ضرورياً على GitHub Pages لكن لا يضر وجوده) إلى مستودع GitHub جديد (مثلاً `rinawi-tech`).
2. فعّل **GitHub Pages** من Settings → Pages (Branch: `main` / root) واربط الدومين الخاص بك (مثل `rinawitech.com`).
3. الروابط الجاهزة بعد النشر:
   - **رابط الزبائن:** `https://rinawitech.com/` (يفتح واجهة الزبائن فقط، ويبقى حساب كل زبون مفتوحاً تلقائياً على هاتفه مع تحديث فوري من Cloudflare).
   - **رابط لوحة تحكم المحل (خاص بك فقط):** `https://rinawitech.com/admin.html` (محمي برمز `ADMIN_PIN` المخزّن في Cloudflare).
