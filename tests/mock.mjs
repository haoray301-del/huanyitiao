// 假的 AI、照片库和 GitHub，按真实格式回话
import fs from "node:fs";
const h = JSON.parse(fs.readFileSync(new URL("../feed.json", import.meta.url), "utf8")).find(c => c.id === "haenyeo");
export const log = []; export const cfg = { fail: null, slip: {}, pause: false };
const SRC = ["https://www.etoday.co.kr/news/view/1", "https://korean-vibe.com/article/2", "https://www.newsnjeju.com/news/3", "https://biz.heraldcorp.com/4"];
const long = h.long.map(b => b.t === "img" ? { t: "img", n: 2, cap: "老照片里的海女" } : b.t === "q" ? { ...b } : b);
const P = {
  pick: { topic: "济州海女十年", field: "海边的职业", region: "东亚", event: "2026-12-09", lang: "ko", word: { w: "숨비소리", say: "x", x: "y" }, facts: Array.from({ length: 14 }, (_, i) => ({ f: "事实" + i, by: "谁", url: SRC[i % 4] })), quotes: [], sides: [], unknown: ["基因那条还没证实"], photos: ["haenyeo jeju", "jeju divers"], links: SRC.map(u => ({ t: "x", u })) },
  write: { name: "海女的那一声哨", hero: "word", title: "숨비소리", gloss: "济州话：浮出水面那一声哨", line: "韩国济州岛的海女，靠一口气下海。现在只剩 2,371 人。", shots: [{ n: 0, cap: "济州海女" }, { n: 1, cap: "两位海女" }], head: "最后一口气，\n留给上来那一刻", long, links: SRC.map(u => ["某媒体，韩语", u]) },
  check: { ok: true, fixes: [{ old: "海藻产量 15 年少了 97%", new: "海藻产量 15 年减少了 97%", why: "说法更准" }, { old: "稿子里没有的话", new: "x", why: "找不到" }], unsure: ["1970 年的人数"] },
  en: { name: "Whistle", field: "Sea work", title: "x", gloss: "g", line: "l", head: "h", shots: [{ cap: "a", when: "Archive photo" }], links: [], long: h.en.long },
  revise: { fixes: [{ old: "海女的那一声哨", new: "一声哨", why: "短一点" }] }
};
const kind = t => t.includes("你是图片编辑") ? "look" : t.includes("请你顺一遍") ? "smooth" : t.includes("主编的要求") ? "revise" : t.includes("博物馆藏品去掉背景") ? "tlook" : t.includes("这次写一件博物馆里的东西") ? "thing" : t.includes("请找一件值得写的真事") ? "pick" : t.includes("这是查证好的材料") ? "write" : t.includes("事实核对员，专门挑错") ? "check" : t.includes("自然的英文版") ? "en" : t.includes("这篇稿子要改") ? "revise" : "test";
let n = {};
export const reset = () => { n = {}; log.length = 0; cfg.fail = null; cfg.slip = {}; cfg.pause = false; cfg.break = null; };
const stream = parts => { const s = parts.map(p => `event: x\r\ndata: ${JSON.stringify(p)}\r\n\r\n`).join(": keep-alive\r\n\r\n") + "data: [DONE]\n\n", b = new TextEncoder().encode(s); return new Response(new ReadableStream({ start(c) { for (let i = 0; i < b.length; i += 777) c.enqueue(b.slice(i, i + 777)); c.close(); } }), { headers: { "content-type": "text/event-stream" } }); };
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.startsWith("https://commons.wikimedia.org")) return Response.json({ query: { pages: [0, 1, 2, 3].map(i => ({ title: `File:H${i}.jpg`, imageinfo: [{ mime: "image/jpeg", width: 2848, height: 4272, thumburl: `https://thumb.wikimedia.org/w/H${i}.jpg?utm_source=x`, descriptionurl: `https://commons.wikimedia.org/wiki/File:H${i}.jpg`, extmetadata: { LicenseShortName: { value: i === 3 ? "CC BY-NC 2.0" : "CC BY-SA 3.0" }, Artist: { value: '<a href="x">Ido<b>bi</b></a>' }, DateTimeOriginal: { value: "2012-09-21 07:32" }, ImageDescription: { value: "Haenyeo <script>alert(1)</script>" } } }] })) } });
  if (u.includes("wikimedia.org/w/")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
  if (u.includes("/repos/")) { log.push([o.method || "GET", u.split("/repos/")[1], o.body && JSON.parse(o.body)]); return Response.json(cfg.gh || { html_url: "https://github.com/x" }); }
  const body = JSON.parse(o.body), msg = !!body.messages, c0 = msg ? body.messages[0].content : body.input[0].content, q = typeof c0 === "string" ? c0 : c0.at(-1).text, k = kind(q); log.push([k, body.model, body.tools && body.tools[0].type, o.headers]);
  if (/v4-pro/.test(body.model) && body.tools) return new Response('{"type":"error","error":{"type":"invalid_request_error","message":"The server-side tool calls are unavailable for model deepseek-v4-pro."}}', { status: 400 });
  if (/v4-pro/.test(body.model) && Array.isArray(c0) && c0.some(x => x.type === "image")) return new Response("pro cannot see", { status: 400 });
  if (k === "tlook") P.tlook = { pics: c0.filter(x => /image/.test(x.type)).map((_, i) => ({ n: i, hit: i, bad: i === 0 })) };
  if (k === "thing") { const { event, ...rest } = P.pick; P.thing = { ...rest, clue: 0, cname: "象牙号角", when: "约 1500 年", place: "西非", mus: "克利夫兰艺术博物馆" }; }
  if (k === "look") { cfg.imgs = c0.filter(x => /image/.test(x.type)); const n = cfg.imgs.length; P.look = { pics: Array.from({ length: n }, (_, i) => ({ n: i, see: "看到" + i, match: i === 0 ? 1 : 3, hit: 2, x: 20 + i * 10, y: 140, bad: false })) }; }
  if (cfg.fail) return new Response(cfg.fail[1], { status: cfg.fail[0] });
  n[k] = (n[k] || 0) + 1;
  if (cfg.break && cfg.break.at === k && n[k] <= cfg.break.times) { const m = cfg.break.mode; return m === "timeout" ? new Response('data: {"type":"message_start","message":{"usage":{}}}\n\ndata: {"error":{"message":"timeout"}}\n\n') : m === "close" ? new Response('data: {"type":"message_start","message":{"usage":{}}}\n\n') : new Response('data: {"type":"message_delta","delta":{"stop_reason":"' + m + '"}}\n\ndata: {"type":"message_stop"}\n\n'); }
  if (k === "en" || k === "smooth") { const line = q.split("\n").find(l => l.startsWith('{"')), m = JSON.parse(line); P[k] = Object.fromEntries(Object.entries(m).map(([a, b]) => [a, k === "en" ? "EN " + a : b])); }
  let t = k === "test" ? "通" : "好的，结果如下：\n```json\n" + JSON.stringify(P[k]) + "\n```";
  if (cfg.slip[k] && n[k] <= cfg.slip[k].times) t = cfg.slip[k].to(P[k]);
  if (msg) {
    const paused = cfg.pause && k === "pick" && body.messages.length === 1;
    return stream([{ type: "message_start", message: { usage: { input_tokens: 1000, cache_read_input_tokens: 50 } } },
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } }, { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "想" } }, { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "s" } }, { type: "content_block_stop", index: 0 },
      ...(body.tools ? [{ type: "content_block_start", index: 1, content_block: { type: "server_tool_use", id: "a", name: "web_search", input: {} } }, { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"que' } }, { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: 'ry":"제주 해녀"}' } }, { type: "content_block_stop", index: 1 }, { type: "content_block_start", index: 2, content_block: { type: "web_search_tool_result", tool_use_id: "a", content: SRC.map(url => ({ type: "web_search_result", url, title: "t" })) } }] : []),
      ...(paused ? [] : [{ type: "content_block_start", index: 3, content_block: { type: "text", text: "" } }, ...t.match(/[\s\S]{1,400}/g).map(x => ({ type: "content_block_delta", index: 3, delta: { type: "text_delta", text: x } }))]),
      { type: "message_delta", delta: { stop_reason: paused ? "pause_turn" : "end_turn" }, usage: { output_tokens: 500 } }, { type: "message_stop" }]);
  }
  return stream([{ type: "response.created", response: {} }, ...(body.tools ? [{ type: "response.output_item.done", item: { type: "web_search_call", action: { type: "search", queries: ["제주 해녀"], sources: SRC.map(url => ({ url })) } } }] : []), ...t.match(/[\s\S]{1,400}/g).map(x => ({ type: "response.output_text.delta", delta: x })), { type: "response.completed", response: { status: "completed", output: [], usage: { input_tokens: 1000, output_tokens: 500 } } }]);
};
