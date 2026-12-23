// 离线用。页面和文字：先上网拿最新的，三秒没回音就用手机里存的。照片和字体：存过就直接用
// 照片和字体都在自己网站上（img/、fonts/）。只有“我的 AI”在手机上现场写的那条，照片还是从 Wikimedia 拿，也一样存下来
const SHELL = "shell-v3", PICS = "pics-v2", FONTS = "fonts-v2", MAX = 400;
const FILES = ["./", "cards.js", "cards.en.js", "feed.json", "manifest.webmanifest", "icons/192.png", "maker.js", "share.js", "lib/qrcode.mjs", "fonts/fonts.css"];
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![SHELL, PICS, FONTS].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

async function newest(req, key) {
  const box = await caches.open(SHELL), old = await box.match(key);
  const net = fetch(req.url, { cache: "no-cache" }).then(r => { if (r.ok) { box.put(key, r.clone()); return r; } throw new Error(r.status); });
  if (!old) return net;
  net.catch(() => {});
  return Promise.race([net, new Promise(ok => setTimeout(ok, 3000, old))]).catch(() => old);
}
// 先把照片交给页面，一边下载一边显示，再在后台存一份。以前要等整张下载完、存好才交给页面，
// 网慢的时候封面一直是黑的；万一存的那一步卡住，照片就永远出不来
async function kept(e, req, name) {
  const box = await caches.open(name), old = await box.match(req.url);
  if (old) return old;
  const r = await fetch(req);
  if (r.ok) e.waitUntil(box.put(req.url, r.clone()).then(async () => { // 手机存满了就不存，照样能看
    if (name === PICS) { const all = await box.keys(); for (const k of all.slice(0, Math.max(0, all.length - MAX))) await box.delete(k); }
  }).catch(() => {}));
  return r;
}
self.addEventListener("fetch", e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET") return;
  if (/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)) return e.respondWith(kept(e, new Request(u.href, { mode: "cors", credentials: "omit" }), PICS).catch(() => fetch(req)));
  if (u.origin !== location.origin || /\/(sw\.js|check\.html|desk\.html)$|\/(drafts|s)\//.test(u.pathname)) return;
  if (req.mode === "navigate") return e.respondWith(newest(req, "./"));
  if (/\/fonts\/.+\.woff2$/.test(u.pathname)) return e.respondWith(kept(e, req, FONTS));
  e.respondWith(/\/(img|icons|lib)\//.test(u.pathname) ? kept(e, req, PICS) : newest(req, u.origin + u.pathname));
});
