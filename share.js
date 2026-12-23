// 分享用的长图：照片、标题、那句话，右下角一个二维码。朋友不点开也看得明白，想看全文就扫码
import qrcode from "./lib/qrcode.mjs";

const W = 1080, PAD = 64;
// 平常是黑底。很暗的博物馆藏品放暖灰底，跟页面上一样；DARK 和 index.html、radar/museum.py 里的是同一个数
const DARK = 0.2, NIGHT = { BG: "#120D0B", INK: "#FFF7F0", DIM: "#B9A89C", SOFT: "#EADCD1", RULE: "#3A2D26" }, WALL = { BG: "#D8D2C6", INK: "#17110F", DIM: "#574C44", SOFT: "#2E2621", RULE: "#B5AB9C", GLOW: "#FFFDF8" };
const SERIF = '"Noto Serif SC","Songti SC",SimSun,serif', SANS = '"Noto Sans SC","PingFang SC","Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei",system-ui,sans-serif';
const bigFont = c => c.hero === "num" || c.face === "sans" ? ["800", '"Barlow Condensed","Arial Narrow",' + SANS]
  : c.hero === "word" && c.lang === "ko" ? ["900", '"Noto Serif KR",' + SERIF]
  : (c.hero === "word" || c.hero === "sign") && /^[\u0000-\u024f\s?!.,’'-]+$/.test(c.title) ? ["italic 900", '"Playfair Display",Georgia,serif'] : ["900", SERIF];

const picture = src => new Promise((ok, no) => { const i = new Image(); if (!src.startsWith("data:")) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("照片没取到")); i.src = src; });

function lines(x, text, max) { // 中文一个字一个字地折行，英文单词不拆开，标点不放行首
  const out = [];
  for (const para of String(text).split("\n")) {
    let row = "";
    for (const w of para.match(/[A-Za-z0-9\u00c0-\u024f\u0400-\u04ff.,%’'–-]+\s*|./gu) || []) {
      if (row && x.measureText(row + w.trimEnd()).width > max && !/^[，。、；：？！”’）》]/.test(w)) { out.push(row.trimEnd()); row = w.trimStart(); } else row += w;
    }
    if (row.trim()) out.push(row.trimEnd());
  }
  return out;
}

// c 是正在看的那条，shot 是第几张照片，url 是二维码要打开的网址，say 是界面上的几句话
export async function poster(c, shot, url, say) {
  const wall = !!c.black && typeof c.light === "number" && c.light < DARK, { BG, INK, DIM, SOFT, RULE, GLOW } = wall ? WALL : NIGHT;
  const s = c.shots[shot] || c.shots[0], thing = c.type === "object", cv = document.createElement("canvas"), x = cv.getContext("2d");
  const [weight, family] = bigFont(c), body = [c.title, c.over, c.gloss, c.line, say.name, say.slogan, say.scan].join("");
  await Promise.all([`${weight} 90px ${family}`, `900 60px ${SERIF}`, `400 34px ${SANS}`, `700 34px ${SANS}`].map(f => document.fonts.load(f, body).catch(() => {})));
  const img = await picture(s.src);

  // 先排版，算出要多高，再画
  const todo = []; let y;
  const text = (font, color, str, gap, lead, before = 0) => { x.font = font; const size = +/(\d+)px/.exec(font)[1]; y += before; for (const l of lines(x, str, W - PAD * 2)) { y += lead * size; const at = y; todo.push(() => { x.font = font; x.fillStyle = color; x.fillText(l, PAD, at - size * .22); }); } y += gap; };
  const title = () => {
    const rows = c.title.split("\n"); let size = rows.length > 1 ? 150 : 210;
    const widest = () => { x.font = `${weight} ${size}px ${family}`; return Math.max(...rows.map(r => x.measureText(r).width)); };
    while (size > 84 && widest() > W - PAD * 2) size -= 4;
    text(`${weight} ${size}px ${family}`, INK, c.title, 14, 1.16);
  };
  if (thing) {
    y = 56; if (c.over) text(`400 32px ${SANS}`, DIM, c.over, 4, 1.5); title();
    const top = y + 10, h = 760; y = top + h + 24;
    // 四角是空的（去过底）就打一圈光；四角是黑的（比如太空照片）就让黑边融进底色
    const t = document.createElement("canvas"), tx = t.getContext("2d"); t.width = t.height = 20; tx.drawImage(img, 0, 0, 20, 20);
    const d = tx.getImageData(0, 0, 20, 20).data, corner = [0, 19, 380, 399].map(i => [d[i * 4 + 3], d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]]), cut = corner.every(([a]) => a < 40) || s.round, dark = !cut && corner.every(([, v]) => v < 90);
    todo.unshift(() => {
      if (cut) { const g = x.createRadialGradient(W / 2, top + h / 2, 40, W / 2, top + h / 2, 620); g.addColorStop(0, GLOW ? GLOW + "B3" : (c.tone || "#5A4438") + "99"); g.addColorStop(1, BG + "00"); x.fillStyle = g; x.fillRect(0, 0, W, top + h + 300); }
      const k = s.fill ? Math.max((W - PAD * 2) / img.width, h / img.height) : Math.min((W - PAD * 2) / img.width, h / img.height), w = img.width * k, hh = img.height * k;
      x.save(); x.beginPath(); if (s.round) x.arc(W / 2, top + h / 2, h / 2, 0, 7); else x.rect(PAD, top, W - PAD * 2, h); x.clip(); if (dark) x.globalCompositeOperation = "lighten"; x.drawImage(img, (W - w) / 2, top + (h - hh) / 2, w, hh); x.restore();
    });
  } else {
    const h = 1120, [px, py] = String(s.fit || "50% 0").split(" ").map(v => (parseFloat(v) || 0) / 100); y = h - 150;
    todo.unshift(() => {
      const k = Math.max(W / img.width, h / img.height), w = img.width * k, hh = img.height * k;
      x.save(); x.beginPath(); x.rect(0, 0, W, h); x.clip(); x.drawImage(img, (W - w) * px, (h - hh) * py, w, hh); x.restore();
      const g = x.createLinearGradient(0, h - 620, 0, h); g.addColorStop(0, BG + "00"); g.addColorStop(.62, BG + "D9"); g.addColorStop(1, BG); x.fillStyle = g; x.fillRect(0, h - 620, W, 621);
    });
    if (c.title.includes("\n") || x.measureText(c.title).width) title();
  }
  if (c.gloss) text(`700 38px ${SANS}`, INK, c.gloss, 12, 1.5);
  if (c.line) text(`400 36px ${SANS}`, SOFT, c.line, 10, 1.62);
  for (const [t, v] of [...(c.bars || []).map(b => [b[0], b[1]]), ...(c.split || []).map(b => [b[0], b[1] + "%"])]) text(`400 34px ${SANS}`, SOFT, `${t}  ${v}`, 2, 1.6);
  text(`400 24px ${SANS}`, DIM, (c.black ? [s.by || c.credit] : [s.cap, s.when, s.by || c.credit]).filter(Boolean).join(say.comma), 26, 1.5, 14);

  const q = qrcode(0, "M"); q.addData(url); q.make();
  const n = q.getModuleCount(), cell = Math.floor(196 / n), side = cell * n, box = side + 28, fy = y; y += Math.max(box, 200) + 56;
  todo.push(() => {
    x.fillStyle = RULE; x.fillRect(PAD, fy, W - PAD * 2, 2);
    const bx = W - PAD - box, by = fy + 34; x.fillStyle = "#fff"; x.beginPath(); x.roundRect(bx, by, box, box, 16); x.fill(); x.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(bx + 14 + k * cell, by + 14 + r * cell, cell, cell);
    x.fillStyle = INK; x.font = `900 56px ${SERIF}`; x.fillText(say.name, PAD, fy + 98);
    x.fillStyle = DIM; x.font = `400 28px ${SANS}`; x.fillText(say.slogan, PAD, fy + 148); x.fillText(say.scan, PAD, fy + 192);
  });

  cv.width = W; cv.height = Math.ceil(y); x.textBaseline = "alphabetic"; x.fillStyle = BG; x.fillRect(0, 0, W, cv.height);
  todo.forEach(f => f());
  return cv;
}
