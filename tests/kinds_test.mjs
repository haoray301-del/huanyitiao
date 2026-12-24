// 不上网、不花钱：试一下“先抽类”。用法：node tests/kinds_test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { readKinds, weight, pickKind, recentKinds, choose, BACK } from "../bot/kinds.mjs";

// 1. 网站名单：每家都有类，类都在 kinds.csv 里，每类至少一家
const kinds = readKinds(), names = kinds.map(k => k.name);
assert.equal(kinds.length, 16, "应该是 16 类");
assert.ok(kinds.every(k => k.about), "每类都要写清写什么样的故事");
const [head, ...rows] = fs.readFileSync("radar/sites.csv", "utf8").trim().split("\n");
assert.equal(head, "名字,国家或地区,大洲,语言,RSS网址,类");
const kindOf = rows.map(r => r.split(",").at(-1).trim());
assert.ok(rows.every(r => r.split(",").length === 6), "每行都是 6 格，名字里不能有英文逗号");
for (const k of kindOf) assert.ok(names.includes(k), "名单里有不认识的类：" + k);
for (const k of names) assert.ok(kindOf.includes(k), "这一类还没有网站：" + k);
assert.equal(kindOf.filter(k => k === "时事新闻").length, 101, "原来那 101 家都算时事新闻");
assert.ok(rows.every(r => /^https?:\/\//.test(r.split(",")[4])), "网址要以 http 开头");

// 2. 最近写过的往后排，但不完全排除
assert.equal(weight("太空", []), 1);
assert.equal(weight("太空", ["艺术", "太空"]), 0.05, "上一条刚写过的，机会最小");
assert.ok(weight("太空", ["太空", "艺术", "音乐"]) > weight("太空", ["艺术", "音乐", "太空"]), "越早写过越接近 1");
assert.equal(weight("太空", ["太空", ...Array(BACK).fill("艺术")]), 1, "太久以前写过的不算");
let seed = 1; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const count = {}; for (let i = 0; i < 16000; i++) { const k = pickKind(kinds, ["太空", "时事新闻"], rand).name; count[k] = (count[k] || 0) + 1; }
assert.ok(count["时事新闻"] > 0 && count["时事新闻"] < count["音乐"] / 5, "刚写过的时事很少被抽到，但不是零：" + count["时事新闻"]);
assert.ok(count["太空"] > count["时事新闻"], "上上条写过的比上一条写过的机会大");
assert.ok(Object.keys(count).length === 16, "每一类都抽得到");
const fair = Object.entries(count).filter(([k]) => !["太空", "时事新闻"].includes(k)).map(([, v]) => v);
assert.ok(Math.max(...fair) / Math.min(...fair) < 1.3, "没写过的类机会差不多：" + fair);

// 3. 以前的卡片没记类，就跳过；按日期排
assert.deepEqual(recentKinds([{ added: "2026-12-20", kind: "艺术" }, { added: "2026-12-01" }, { added: "2026-12-22", kind: "太空" }, { added: "2026-12-10", kind: "吃的" }]), ["吃的", "艺术", "太空"]);

// 4. 抽到哪一类，就只给 AI 这一类的线索
const clue = (kind, site, region, i) => ({ kind, site, region, place: region, title: site + i, link: "https://x.org/" + site + i });
const clues = [...Array.from({ length: 30 }, (_, i) => clue("时事新闻", "S" + (i % 6), ["欧洲", "非洲", "东亚"][i % 3], i)), ...Array.from({ length: 10 }, (_, i) => clue("艺术", "Colossal", "北美洲", i)), ...Array.from({ length: 5 }, (_, i) => clue(undefined, "旧", "欧洲", i))];
seed = 7;
const art = choose({ kinds: kinds.filter(k => k.name === "艺术"), clues, recent: [], rand });
assert.equal(art.kind.name, "艺术"); assert.ok(art.radar.length === 10 && art.radar.every(x => x.kind === "艺术"), "只有一家网站的类，线索也够用");
const news = choose({ kinds: kinds.filter(k => k.name === "时事新闻"), clues, recent: [], rand });
assert.ok(news.radar.every(x => (x.kind || "时事新闻") === "时事新闻"), "没写类的旧线索算时事");
const per = {}; news.radar.forEach(x => per[x.site] = (per[x.site] || 0) + 1); assert.ok(Math.max(...Object.values(per)) <= 4, "网站多的类，每家最多 4 条");
const only = choose({ kinds, clues, recent: [], rand });
assert.ok(["时事新闻", "艺术"].includes(only.kind.name), "只从今天有线索的类里抽");
const none = choose({ kinds, clues: [], recent: [], rand });
assert.ok(none.kind && none.radar.length === 0, "一条线索都没有，照样抽类，让 AI 自己找");
console.log("抽类没问题。16000 次里：", Object.entries(count).sort((a, b) => a[1] - b[1]).map(([k, v]) => k + v).join(" "));
