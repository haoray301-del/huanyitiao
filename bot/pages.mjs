// 给每条内容做一个小网页 s/编号.html：把链接发到聊天里，能看到照片和标题，点开就跳到那一条
import fs from "node:fs";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function pages(site, cards) {
  fs.mkdirSync("s", { recursive: true });
  for (const c of cards) {
    if (!/^[\w-]+$/.test(c.id)) continue;
    const pic = fs.existsSync(`s/${c.id}.jpg`) ? `s/${c.id}.jpg` : c.shots[0].src, title = c.title.replace(/\n/g, ""), head = c.hero === "word" || c.hero === "num" || c.hero === "sign" ? `${title}｜${c.name}` : title, about = [c.gloss, c.line || c.over].filter(Boolean).join("。").replace(/。。/g, "。");
    fs.writeFileSync(`s/${c.id}.html`, `<!DOCTYPE html>
<html lang="zh-Hans"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(head)} · 换一条</title><meta name="description" content="${esc(about)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="换一条"><meta property="og:title" content="${esc(head)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="${esc(site + pic)}"><meta property="og:url" content="${esc(`${site}s/${c.id}.html`)}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=../#${c.id}"><style>body{margin:0;background:#120D0B;color:#FFF7F0;font:18px/1.7 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center}a{color:inherit}</style></head>
<body><a href="../#${c.id}">${esc(head)}<br>点这里打开</a></body></html>
`);
  }
}
export const cards = () => { const f = new Function(fs.readFileSync("cards.js", "utf8") + ";return CARDS"); return [...f(), ...JSON.parse(fs.readFileSync("feed.json", "utf8"))]; };
if (import.meta.url === `file://${process.argv[1]}`) pages(process.argv[2], cards()); // 手动全部重做：node bot/pages.mjs 网址
