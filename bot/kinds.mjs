// 每天写稿前先抽一个类（像 B 站分区），再从这个类的线索里选题。
// 最近写过的类往后排，但不完全排除。这套规则不显示给读者看。
import fs from "node:fs";

export const BACK = 8; // 只看最近写过的 8 条

// 类的名单和每类写什么，在 radar/kinds.csv 里改
export function readKinds(file = "radar/kinds.csv") {
  const [, ...rows] = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
  return rows.map(r => { const i = r.indexOf(","); return { name: r.slice(0, i).trim(), about: r.slice(i + 1).trim() }; }).filter(k => k.name);
}

// 一个类有多大机会被抽到：最近没写过的是 1；上一条刚写过的只剩 0.05，越早写过的越接近 1
export function weight(name, recent) {
  const i = [...recent].reverse().indexOf(name); // 0 = 最近一条
  return i < 0 || i >= BACK ? 1 : 0.05 + 0.95 * i / BACK;
}

// kinds：可以抽的类；recent：最近写过的类，按时间排，最新的在最后
export function pickKind(kinds, recent, rand = Math.random) {
  if (!kinds.length) return null;
  const w = kinds.map(k => weight(k.name, recent)), all = w.reduce((a, b) => a + b, 0);
  let r = rand() * all;
  for (let i = 0; i < kinds.length; i++) if ((r -= w[i]) < 0) return kinds[i];
  return kinds.at(-1);
}

// 从写过的卡片里拿出最近的类。以前的卡片没记类，就跳过
export const recentKinds = cards => cards.filter(c => c && c.kind).sort((a, b) => String(a.added || "").localeCompare(String(b.added || ""))).map(c => c.kind).slice(-BACK);

// 今天先抽类，再把这个类的线索排好：每家最多几条，各大洲轮流拿，哪边网站多也不占便宜
export function choose({ kinds, clues, recent, rand = Math.random }) {
  const has = new Set(clues.map(x => x.kind || "时事新闻"));
  const open = kinds.filter(k => has.has(k.name));
  const kind = pickKind(open.length ? open : kinds, recent, rand); // 今天一条线索都没抓到，也照样抽类，让 AI 自己上网找
  const mine = clues.filter(x => (x.kind || "时事新闻") === (kind && kind.name));
  const sites = new Set(mine.map(x => x.site)).size, most = Math.max(4, Math.ceil(20 / Math.max(1, sites)));
  const per = {}, bag = {};
  for (const x of [...mine].sort(() => rand() - .5)) if ((per[x.site] = (per[x.site] || 0) + 1) <= most) (bag[x.region] ||= []).push(x);
  const radar = []; for (let i = 0; i < 22; i++) for (const k in bag) if (bag[k][i]) radar.push(bag[k][i]);
  return { kind, radar, bag };
}
