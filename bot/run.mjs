// 每天在 GitHub 上跑的机器人。用法：node bot/run.mjs make | reply
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { AIS, make, revise, Trouble } from "../maker.js";
import { pages, cards } from "./pages.mjs";
import { readKinds, recentKinds, choose } from "./kinds.mjs";

const { AI = "deepseek", AI_KEY = "", AI_MODEL = "", AI_LEVEL = "save", GITHUB_TOKEN = "", GITHUB_REPOSITORY = "", WISH = "", BODY = "", ISSUE = "", GITHUB_STEP_SUMMARY, AI_URL, RADAR, MUSEUM, GITHUB_API_URL = "https://api.github.com" } = process.env;
const [owner, repo] = GITHUB_REPOSITORY.split("/"), site = `https://${(owner || "").toLowerCase()}.github.io/${repo}/`;
const UA = { "user-agent": `huanyitiao-bot/1.0 (https://github.com/${GITHUB_REPOSITORY})` };
const me = { ai: AIS[AI] ? AI : "deepseek", key: AI_KEY.trim(), model: AI_MODEL.trim() || undefined, level: AI_LEVEL, url: AI_URL };
const say = t => { console.log(t); if (GITHUB_STEP_SUMMARY) fs.appendFileSync(GITHUB_STEP_SUMMARY, t + "\n\n"); };
const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : d;
const write = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1) + "\n");
const gh = async (path, body, method = "POST") => {
  const r = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, { method, headers: { ...UA, authorization: "Bearer " + GITHUB_TOKEN, accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`GitHub ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? {} : r.json();
};
const WHY = { key: "密钥不对，或者已经失效。去仓库的 Settings → Secrets and variables → Actions，把 AI_KEY 重新填一遍。", money: `账户里的钱用完了，去充值：${AIS[me.ai].pay}`, busy: "AI 那边太忙或出了故障，明天会自动再试。", net: "连不上 AI 的服务器，明天会自动再试。", cut: "写到一半断了，明天会自动再试。", no: "这个题目 AI 不肯写，明天会换一个。", wrong: "换了两个题目，核对下来都站不住，没有采用。明天会自动再试。", bad: "写出来的稿子不合格，没有采用。明天会自动再试。", other: "AI 不接受这次请求。" };
const cost = () => me.used ? (me.used.usd ? `这次大约花了 ${me.used.usd.toFixed(2)} 美元，约 ${(me.used.usd * 7).toFixed(1)} 元人民币。` : "") + `用的是“${me.level === "smart" ? "更聪明" : "省钱"}”，读 ${me.used.in}，写 ${me.used.out} token。` : "";
const md = t => String(t).replace(/@/g, "@\u200b").replace(/[<>]/g, "");

// 压缩成适合手机的大小（WebP，最长边 1280），返回新的文件名。这台电脑上没有 Pillow 就先存原图，不耽误写稿
function shrink(f) {
  try { return execFileSync("python3", ["bot/shrink.py", f], { encoding: "utf8" }).trim() || f; }
  catch (e) { console.log(`::warning::照片没压缩，先存了原图：${f}`); return f; }
}
async function localPhotos(card) { // 照片存进仓库，页面只从自己网站拿，不靠别人的网站
  const kept = new Map();
  const grab = async p => {
    if (/^img\//.test(p.src)) return;
    if (!kept.has(p.src) && p.src.startsWith("file:")) { // 博物馆的照片，已经在这台机器上去好底了
      const f = `img/${card.id}-${kept.size + 1}.webp`; fs.copyFileSync(p.src.slice(5), f); kept.set(p.src, f);
      const chat = p.src.slice(5).replace(/\.webp$/, "-share.jpg"); if (fs.existsSync(chat)) { fs.mkdirSync("s", { recursive: true }); fs.copyFileSync(chat, `s/${card.id}.jpg`); }
    }
    if (!kept.has(p.src)) {
      const r = await fetch(p.src, { headers: UA });
      if (!r.ok) throw new Trouble("bad", "照片下载不下来 " + r.status);
      const f = `img/${card.id}-${kept.size + 1}.${/png/.test(r.headers.get("content-type")) ? "png" : /webp/.test(r.headers.get("content-type")) ? "webp" : "jpg"}`;
      fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); kept.set(p.src, shrink(f));
    }
    p.src = kept.get(p.src); delete p.page;
  };
  for (const p of card.shots) await grab(p);
  for (const b of card.long) if (b.t === "img") await grab(b);
  // 封面和左右滑的照片多存一份小图（img/s/），网慢时页面先显示它
  const covers = [...new Set(card.shots.map(p => p.src))];
  try { execFileSync("python3", ["bot/shrink.py", "--small", ...covers], { encoding: "utf8" }); }
  catch (e) { console.log("::warning::封面小图没做成，页面会直接显示大图"); }
}
const drafts = () => fs.existsSync("drafts") ? fs.readdirSync("drafts").filter(f => /^[\w-]+\.json$/.test(f)).map(f => read("drafts/" + f)) : [];

if (process.argv[2] === "make") {
  if (!me.key) {
    say(`## 没有写稿：还没填钥匙\n去 [填钥匙的页面](https://github.com/${GITHUB_REPOSITORY}/settings/secrets/actions/new)，Name 填 \`AI_KEY\`，Secret 粘贴 AI 的 API key，点 Add secret，再回来运行一次。`);
    if (process.env.GITHUB_EVENT_NAME === "workflow_dispatch") { console.log("::error title=还没填钥匙::没有找到 AI_KEY，所以没有写稿。填好再运行一次。"); process.exit(1); }
    process.exit(0); // 每天自动跑的时候不吵人
  }
  const waiting = drafts();
  if (waiting.length >= 3 && !WISH) { say(`已经有 ${waiting.length} 条草稿在等你看，先不写新的，免得白花钱。`); process.exit(0); }
  try {
    const seen = [...cards(), ...waiting].slice(-40).map(c => ({ name: c.name, field: c.field, region: c.region, about: c.line })).concat(read("rejected.json", []).slice(-60));
    // 先抽一个类（最近写过的类靠后），再拿这个类的线索：每家最多几条，各大洲轮流拿，哪边网站多也不会占便宜
    const { kind, radar, bag } = WISH ? { kind: null, radar: [], bag: {} } : choose({ kinds: readKinds(), clues: RADAR ? read(RADAR, []) : [], recent: recentKinds([...cards(), ...waiting]) });
    if (kind) say(`今天抽到的类：${kind.name}`);
    console.log(`· radar ${radar.length} 条线索：${Object.keys(bag).map(k => k + Math.min(22, bag[k].length)).join(" ")}`);
    const things = (MUSEUM && !WISH ? read(MUSEUM, []) : []).map(t => ({ ...t, src: "file:" + t.file, mime: "image/webp", data: fs.readFileSync(t.small).toString("base64") }));
    if (things.length) console.log(`· museum ${things.length} 件藏品`);
    const { card, notes } = await make(me, { seen, radar, kind, things, wish: WISH, headers: UA, on: (s, d) => console.log("·", s, d || "") });
    await localPhotos(card);
    fs.mkdirSync("drafts", { recursive: true });
    write(`drafts/${card.id}.json`, card);
    const list = (h, a) => a.length ? `\n**${h}**\n${a.map(x => "- " + md(x)).join("\n")}\n` : "";
    write("/tmp/issue.json", {
      title: `草稿：${md(card.name)}`, labels: ["草稿"],
      body: `### [点这里看草稿](${site}?draft=${card.id}#${card.id})\n（刚写好时要等一两分钟才打得开）\n\n${md(notes.topic)}\n${notes.clue ? `\n来自 ${md(notes.clue.place)}的 ${md(notes.clue.site)}：[${md(notes.clue.title).replace(/[[\]]/g, "")}](${/^https?:\/\/[^\s()]+$/.test(notes.clue.link) ? notes.clue.link : site})\n` : ""}\n**在下面回复：**\n- \`上线\`：放进软件\n- \`不要\`：删掉\n- \`改：标题太平淡\`：按你说的改，可以改很多次\n${list("核对时已经改掉的", notes.fixed.map(x => `${x.old} → ${x.new || "删掉"}（${x.why || ""}）`))}${list("需要你留意的", [...notes.unsure, ...notes.unfixed.map(x => `“${x.old}”可能有问题：${x.why || ""}`)])}${list("本来就没有定论的", notes.unknown)}\n${me.ai === "deepseek" ? "" : ""}<sub>${AIS[me.ai].name} 写的，${notes.seen ? "照片它一张张看过，也请你看一眼。" : "它没能看到照片，请看一眼照片对不对得上。"}${cost()}</sub>\n<!-- draft:${card.id} -->`
    });
    say(`写好了一条草稿：${card.name}`);
  } catch (e) { say(`今天没写成。${WHY[e.why] || "程序出错了。"}\n\n\`\`\`\n${String(e.message).slice(0, 400)}\n\`\`\``); process.exit(["busy", "bad", "net", "cut", "no", "wrong"].includes(e.why) ? 0 : 1); }
}

if (process.argv[2] === "issue") { // 草稿已经推上去了，再开帖子通知
  const o = read("/tmp/issue.json"); if (o) { const r = await gh("/issues", o); say(r.html_url); }
}

if (process.argv[2] === "reply") {
  const issue = await gh(`/issues/${+ISSUE}`, null, "GET"), id = (/<!-- draft:([\w-]+) -->/.exec(issue.body || "") || [])[1], f = `drafts/${id}.json`, said = BODY.trim();
  const done = async (t, close) => { write("/tmp/reply.json", { t, close }); say(t); };
  if (!id || !fs.existsSync(f)) await done("这条草稿已经处理过了。", true);
  else if (/^上线/.test(said)) {
    const feed = read("feed.json", []), card = read(f);
    card.added = new Date().toISOString().slice(0, 10);
    write("feed.json", [...feed.filter(c => c.id !== id), card]); fs.rmSync(f);
    pages(site, [card]);
    await done(`已经上线：${site}#${id}\n手机上重新打开软件就能看到，最多等几分钟。`, true);
  } else if (/^不要/.test(said)) {
    const c = read(f); [...c.shots, ...c.long.filter(b => b.t === "img")].forEach(p => { if (/^img\/[\w.-]+$/.test(p.src)) { fs.rmSync(p.src, { force: true }); fs.rmSync(p.src.replace(/^img\/(.+)\.\w+$/, "img/s/$1.webp"), { force: true }); } }); fs.rmSync(`s/${id}.jpg`, { force: true });
    // 记下题目，免得过几天又写一遍。只用来避开同一件事，不用来猜谁喜欢什么
    const why = said.replace(/^不要[：:，,\s]*/, "").slice(0, 100);
    write("rejected.json", [...read("rejected.json", []), { name: c.name, field: c.field, region: c.region, ...(c.kind ? { kind: c.kind } : {}), about: c.line }].slice(-200));
    fs.rmSync(f); await done("已经删掉了，同一件事以后不会再写。" + (why ? `\n原因：${md(why)}` : ""), true);
  } else if (/^改/.test(said)) {
    try {
      const m = await revise(me, read(f), said.replace(/^改[：:\s]*/, ""), {});
      write(f, m.card);
      const miss = [...m.missed, ...m.left.map(x => `想把“${x.old}”改成“${x.new}”，但没找到这句`)];
      await done((m.done.length ? `改好了，[再看一眼](${site}?draft=${id}#${id})（等一两分钟）：\n${m.done.map(x => `- ${md(x.old)} → ${md(x.new) || "删掉"}`).join("\n")}` : "没改成，换个说法再试一次。") + (miss.length ? `\n\n**没做到的：**\n${miss.map(x => "- " + md(x)).join("\n")}` : "") + "\n\n满意就回复 `上线`。");
    } catch (e) { await done("没改成。" + (WHY[e.why] || "")); }
  } else await done("没看懂。请回复 `上线`、`不要`，或者 `改：你的要求`。");
}
if (process.argv[2] === "hello" && /^改/.test(BODY.trim())) await gh(`/issues/${+ISSUE}/comments`, { body: "收到，正在改，好了会在这里回复你。不用重复发。" }); // 先应一声
if (process.argv[2] === "answer") {
  const o = read("/tmp/reply.json"); if (o) { await gh(`/issues/${+ISSUE}/comments`, { body: o.t }); if (o.close) await gh(`/issues/${+ISSUE}`, { state: "closed" }, "PATCH"); }
}
