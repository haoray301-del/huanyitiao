// 不上网，试断网缓存 sw.js：照片先交给页面再存；存的那一步卡住，照片也照样要交给页面。用法：node tests/sw_test.mjs
import fs from "node:fs";
import vm from "node:vm";

const src = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
function load({ putHangs = false } = {}) {
  const store = new Map(), on = {}, served = [];
  const box = {
    match: async k => store.get(String(k)),
    put: (k, r) => putHangs ? new Promise(() => {}) : r.arrayBuffer().then(b => { store.set(String(k), new Response(b)); }), // 苹果上存的时候会卡住：用 putHangs 模拟
    keys: async () => [...store.keys()].map(url => ({ url })), delete: async k => store.delete(k.url || k), addAll: async () => {}
  };
  const self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  const ctx = { self, caches: { open: async () => box, keys: async () => [] }, location: { origin: "https://x.io" }, URL, Request, Response, setTimeout, Promise,
    fetch: async r => { served.push(String(r.url || r)); return new Response(new Uint8Array(200000), { status: 200 }); } };
  vm.runInNewContext(src, ctx);
  const get = url => new Promise((ok, no) => {
    const waits = [];
    on.fetch({ request: new Request(url), respondWith: p => Promise.resolve(p).then(ok, no), waitUntil: p => waits.push(p) });
  });
  return { get, served, store };
}
const within = (p, ms) => Promise.race([p.then(r => r && r.ok ? "到了" : "坏了"), new Promise(ok => setTimeout(ok, ms, "卡住"))]);
const say = (name, got, want) => { console.log(name, "→", got); if (got !== want) { console.error("✗ 应该是", want); process.exitCode = 1; } };

{ const s = load(); say("照片正常存", await within(s.get("https://x.io/huanyitiao/img/a.webp"), 500), "到了");
  await new Promise(ok => setTimeout(ok, 50)); say("存下来了", s.store.size === 1 ? "是" : "否", "是");
  await s.get("https://x.io/huanyitiao/img/a.webp"); say("第二次不用上网", String(s.served.length), "1"); }
{ const s = load({ putHangs: true }); say("存照片卡住，照片照样交给页面", await within(s.get("https://x.io/huanyitiao/img/b.webp"), 500), "到了"); }
{ const s = load({ putHangs: true }); say("字体也一样", await within(s.get("https://x.io/huanyitiao/fonts/noto-serif-sc/001.woff2"), 500), "到了"); }
if (!process.exitCode) console.log("断网缓存没问题");
