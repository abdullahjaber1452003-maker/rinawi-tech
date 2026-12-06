$utf8 = New-Object System.Text.UTF8Encoding($false)

# 1. Radical sw.js: ZERO HTML/JS caching (notifications + PWA install only)
$swCode = @'
const CACHE_NAME = 'rinawi-pwa-v62';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(req, { cache: 'no-store' }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) ? event.notification.data.url : './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if (targetUrl && targetUrl !== './index.html' && 'navigate' in client) {
            return client.navigate(targetUrl).then((c) => (c && c.focus ? c.focus() : client.focus())).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
'@.Trim()
[System.IO.File]::WriteAllText("$PWD\sw.js", $swCode, $utf8)

# 2. Bump all hardcoded v58/v59/v60/v61 across all HTML & JS files to v62
$files = @('admin.html', 'index.html', 'v30_admin.js', 'v30_customer.js', 'v36_debts.js')
foreach ($fn in $files) {
  $p = "$PWD\$fn"
  if (Test-Path $p) {
    $c = [System.IO.File]::ReadAllText($p, $utf8)
    $c = $c -replace "APP_VERSION\s*=\s*'(58|59|60|61)'", "APP_VERSION = '62'"
    $c = $c -replace "'v(58|59|60|61)'", "'v62'"
    $c = $c -replace '>v(58|59|60|61)<', '>v62<'
    $c = $c -replace '\?v=(58|59|60|61)', '?v=62'
    if ($fn -eq 'admin.html' -or $fn -eq 'index.html') {
      $c = $c.Replace(
        "u.searchParams.set('v', j.v);",
        "u.searchParams.set('v', j.v);`n          u.searchParams.set('t', Date.now());"
      )
      $c = $c.Replace(
        "if (j && j.v && String(j.v) !== APP_VERSION) {",
        "if (j && j.v && String(j.v) !== APP_VERSION) {`n          if ('serviceWorker' in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.update().catch(() => {}))); }"
      )
    }
    [System.IO.File]::WriteAllText($p, $c, $utf8)
  }
}

# 3. Set version.json cleanly to 62
[System.IO.File]::WriteAllText("$PWD\version.json", '{"v":"62"}', $utf8)

git add -A
git commit -m "v62: radical zero-cache sw.js + unify version v62 across all html/js files"
git push origin main
Write-Host "V62 PUSHED SUCCESSFULLY!" -ForegroundColor Green