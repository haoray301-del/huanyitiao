"""不上网，试博物馆底色和照片压缩。用法：python tests/look_test.py （要有 pillow 和 numpy）"""
import json
import re
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

here = Path(__file__).parent.parent
sys.path.insert(0, str(here / "radar"))
sys.path.insert(0, str(here / "bot"))
import museum
import shrink


def thing(rgb, size=400):
    """一件假藏品：透明底上一个圆。"""
    a = np.zeros((size, size, 4), np.uint8)
    y, x = np.ogrid[:size, :size]
    inside = (x - size / 2) ** 2 + (y - size / 2) ** 2 < (size * 0.4) ** 2
    a[inside] = (*rgb, 255)
    a[~inside] = (255, 255, 255, 0)        # 透明的地方是白的，不能算进亮度
    return Image.fromarray(a, "RGBA")


# 亮度只看藏品本身
assert museum.light(thing((0, 0, 0))) == 0
assert museum.light(thing((255, 255, 255))) == 1
assert abs(museum.light(thing((128, 128, 128))) - 0.502) < 0.01
# 黑漆盒上一圈金边：大半是黑的，还是算暗
box = np.array(thing((20, 16, 14)))
box[150:170, :, :3] = (220, 180, 60)
assert museum.light(Image.fromarray(box)) < museum.DARK
assert museum.wall_of(0.09) == museum.WALL and museum.wall_of(0.35) == museum.BLACK

# 真照片：已上线的西吉斯蒙多铜章，青铜偏暗但还看得清，放黑底；把它压暗成黑铁的样子，就换暖灰底
medal = Image.open(here / "img/20261223-sigi-1.webp")
bright = museum.light(medal)
assert bright > museum.DARK, bright
dim = medal.copy()
dim.paste(Image.eval(medal.convert("RGB"), lambda v: v * 0.3), mask=medal.getchannel("A"))
assert museum.light(dim) < museum.DARK, museum.light(dim)
feed = json.loads((here / "feed.json").read_text(encoding="utf-8"))
for card in feed:
    if card.get("black"):
        assert isinstance(card.get("light"), (int, float)), f"{card['id']} 没有亮度"
        assert abs(card["light"] - museum.light(Image.open(here / card["shots"][0]["src"]))) < 0.02, card["id"]

# 页面、分享图和雷达用的是同一个分界线
for f in ["index.html", "share.js"]:
    found = re.findall(r"DARK = ([\d.]+)", (here / f).read_text(encoding="utf-8"))
    assert found and all(float(v) == museum.DARK for v in found), (f, found)

# 页面只从自己网站拿照片和字体
for f in ["index.html", "cards.js", "cards.en.js", "feed.json", "share.js"]:
    text = (here / f).read_text(encoding="utf-8")
    assert not re.search(r"fonts\.(googleapis|gstatic)\.com", text), f
for card in feed:
    for p in card["shots"] + [b for b in card["long"] if b["t"] == "img"]:
        assert p["src"].startswith("img/") and (here / p["src"]).exists(), (card["id"], p["src"])
# 每张封面和左右滑的照片都有小图（img/s/），几十 KB
sys.path.insert(0, str(here / "tests"))
cards_js = (here / "cards.js").read_text(encoding="utf-8")
covers = set(re.findall(r'shots: \[[^\]]*', cards_js))
srcs = {p["src"] for card in feed for p in card["shots"]} | set(re.findall(r'src: "(img/[^"]+)"', "".join(covers)))
assert len(srcs) > 20, len(srcs)
for src in srcs:
    tiny = shrink.small_of(here / src)
    assert tiny.exists(), f"{src} 没有小图"
    assert tiny.stat().st_size < 80_000, (src, tiny.stat().st_size)
    assert max(Image.open(tiny).size) <= shrink.SMALL_LONG
css = (here / "fonts/fonts.css").read_text(encoding="utf-8")
for url in re.findall(r"url\(([^)]+)\)", css):
    assert not url.startswith("http") and (here / "fonts" / url).exists(), url

# 压缩：大照片缩到 1280，变成 WebP，原来的 jpg 删掉；去过底的保留透明
with tempfile.TemporaryDirectory() as d:
    big = Path(d) / "a.jpg"
    Image.fromarray(np.random.default_rng(1).integers(0, 255, (2000, 3000, 3), np.uint8)).save(big, quality=95)
    out = shrink.shrink(big)
    assert out.suffix == ".webp" and not big.exists() and max(Image.open(out).size) == 1280
    cut = Path(d) / "b.png"
    thing((90, 60, 30), 1600).save(cut)
    out = shrink.shrink(cut)
    assert Image.open(out).mode == "RGBA" and max(Image.open(out).size) == 1280

    out = shrink.small(out)
    assert out == Path(d) / "s" / "b.webp" and max(Image.open(out).size) == shrink.SMALL_LONG and Image.open(out).mode == "RGBA"

print("底色和照片没问题")
