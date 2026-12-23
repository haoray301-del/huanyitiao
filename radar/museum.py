"""
博物馆雷达：从公开藏品里随机挑一批东西，去掉照片的背景，给 AI 选。

用的是两家博物馆自己开放的接口，照片都是 CC0，谁都可以免费用：
  克利夫兰艺术博物馆  https://openaccess-api.clevelandart.org
  大都会艺术博物馆    https://metmuseum.github.io

用法：python radar/museum.py 存到哪个文件夹
要先装：pip install "rembg[cpu]" pillow numpy
"""

import colorsys
import json
import random
import re
import sys
import time
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

import numpy as np
from PIL import Image
try:
    from rembg import new_session, remove
except ImportError:                   # 只有真去背景时才要它；跑测试不用装
    new_session = remove = None

import radar                          # 旁边那个爬虫，下载的本事直接借来用

radar.MAX_SIZE = 40_000_000           # 博物馆的照片很大
Image.MAX_IMAGE_PIXELS = 60_000_000   # 再大就不要了
WANT = 20                             # 最后留多少件给 AI 挑
KINDS = ["Sculpture", "Ceramic", "Metalwork", "Jewelry", "Arms and Armor", "Glass", "Ivory", "Wood",
         "Musical Instrument", "Lacquer", "Jade", "Amulets", "Mask", "Enamel", "Stone"]
ROOMS = [3, 4, 5, 6, 7, 10, 12, 13, 14, 17, 18]          # 大都会的展厅编号，跳过绘画、版画、照片、服装
DARK = 0.2                            # 藏品亮度低于这个就放暖灰底，页面 index.html 和 share.js 里用的是同一个数
BLACK, WALL = "#0c0807", "#d8d2c6"    # 普通藏品的黑底；很暗的藏品（黑漆器、铁器、黑曜石）放的暖灰底，像博物馆的展墙
FLAT = r"paint|print|photo|draw|textile|manuscript|fragment|page|leaf|scroll|book"   # 平的、碎的，放在黑底上不好看
NOT_FOR_SHOW = r"mumm|skull|skeleton|human (hair|bone|remain)|relic of|scalp"        # 人的遗骸不展示


def ask(url):
    return json.loads(radar.download(url))


def cleveland():
    """克利夫兰：每件都带馆方写的说明，故事最多。"""
    found = []
    for kind in random.sample(KINDS, 8):
        try:
            base = "https://openaccess-api.clevelandart.org/api/artworks/?" + urlencode({"cc0": 1, "has_image": 1, "type": kind})
            total = ask(base + "&limit=1")["info"]["total"]
            for one in ask(f"{base}&limit=10&skip={random.randrange(max(1, total - 10))}")["data"] if total else []:
                pictures = one.get("images") or {}
                picture = pictures.get("print") or pictures.get("web")
                note = " ".join(radar.clean(one.get(k), 800) for k in ("did_you_know", "description", "wall_description")).strip()
                if picture and note:
                    found.append({"museum": "Cleveland Museum of Art", "title": one["title"], "date": one.get("creation_date") or "", "culture": (one.get("culture") or [""])[0],
                                  "kind": kind, "made": one.get("technique") or "", "note": note, "link": one["url"], "photo": picture["url"]})
        except Exception as problem:
            print(f"克利夫兰 {kind} 没抓到：{problem}"[:120])
    return found


def met():
    """大都会：只要馆方标出来的重点藏品。"""
    found, base = [], "https://collectionapi.metmuseum.org/public/collection/"
    for room in random.sample(ROOMS, 6):
        try:
            query = {"isHighlight": "true", "hasImages": "true", "departmentId": room, "q": "*", "limit": 100}
            ids = ask(f"{base}v1.1/search?{urlencode(query)}").get("objectIDs") or []
            for number in random.sample(ids, min(6, len(ids))):
                one = ask(f"{base}v1/objects/{number}")
                time.sleep(0.1)       # 慢一点，别给人家添麻烦
                if one.get("isPublicDomain") and one.get("primaryImage"):
                    found.append({"museum": "The Metropolitan Museum of Art", "title": one["title"], "date": one.get("objectDate") or "", "culture": one.get("culture") or one.get("period") or "",
                                  "kind": f"{one.get('classification', '')} {one.get('objectName', '')}".strip(), "made": one.get("medium") or "", "note": "", "link": one["objectURL"], "photo": one["primaryImage"]})
        except Exception as problem:
            print(f"大都会 {room} 号展厅没抓到：{problem}"[:120])
    return found


def main_color(cut):
    """找出这件东西自己的颜色，用来给封面配色。"""
    small = np.array(cut.resize((48, 48)))
    solid = small[small[..., 3] > 200][:, :3] / 255
    colors = [colorsys.rgb_to_hsv(*c) for c in solid]
    colors = sorted(colors, key=lambda c: c[1] * c[2])[len(colors) // 2:] or [(0.07, 0.4, 0.5)]   # 要鲜艳的那一半
    hue, strong, _ = colors[len(colors) // 2]
    r, g, b = colorsys.hsv_to_rgb(hue, min(0.6, max(0.28, strong)), 0.42)
    return "#%02x%02x%02x" % (int(r * 255), int(g * 255), int(b * 255))


def light(cut):
    """这件东西整体有多亮：0 是全黑，1 是全白。只看抠出来的部分，按人眼的感觉算。
    取中间值，不取平均：黑漆盒上有一圈金边，平均值会被金边拉高，可大半个盒子还是黑的，放黑底照样看不清。"""
    a = np.asarray(cut.convert("RGBA"), dtype=np.float32) / 255
    solid = a[a[..., 3] > 0.5]
    if not len(solid):
        return 0.5
    seen = solid[:, 0] * 0.2126 + solid[:, 1] * 0.7152 + solid[:, 2] * 0.0722
    return round(float(np.median(seen)), 3)


def wall_of(bright):
    """很暗的藏品放暖灰底，其余黑底。"""
    return WALL if bright < DARK else BLACK


def cut_out(photo, tool):
    """去掉背景。抠得不干净就返回 None。"""
    picture = Image.open(BytesIO(photo)).convert("RGB")
    picture.thumbnail((1700, 1700))
    cut = remove(picture, session=tool)
    see = np.array(cut)[..., 3] / 255          # 每个点有多实：0 是空的，1 是实的
    edge = np.concatenate([see[0], see[-1], see[:, 0], see[:, -1]]).mean()
    if not 0.05 < see.mean() < 0.85 or edge > 0.03 or ((see > 0.1) & (see < 0.9)).mean() > 0.04:
        return None                            # 太小、太满、碰到边、糊成一片的，都不要
    rows, cols = np.where(see > 0.05)
    cut = cut.crop((cols.min(), rows.min(), cols.max() + 1, rows.max() + 1))
    if not 0.3 < cut.width / cut.height < 2.6 or max(cut.size) < 700:
        return None                            # 太细长、太小的也不要
    return cut


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/museum")
    out.mkdir(parents=True, exist_ok=True)
    first, second = cleveland(), met()
    print(f"克利夫兰 {len(first)} 件，大都会 {len(second)} 件。")
    random.shuffle(first)
    random.shuffle(second)
    pile = [one for pair in zip(first, second) for one in pair] + first[len(second):] + second[len(first):]   # 两家轮着来

    tool, kept, titles, places = new_session("isnet-general-use"), [], set(), {}
    for one in pile:
        words = f"{one['title']} {one['kind']}".lower()
        if len(kept) >= WANT or one["title"] in titles or places.get(one["culture"][:12], 0) >= 2 or re.search(FLAT, words) or re.search(NOT_FOR_SHOW, f"{words} {one['made']} {one['note']}".lower()):
            continue
        try:
            cut = cut_out(radar.download(one["photo"]), tool)
        except Exception as problem:
            print(f"❌ {one['title'][:50]}：{problem}"[:140])
            continue
        if cut is None:
            continue
        titles.add(one["title"])
        places[one["culture"][:12]] = places.get(one["culture"][:12], 0) + 1
        number = len(kept)
        one["tone"] = main_color(cut)
        one["light"] = light(cut)                          # 页面按这个选黑底还是暖灰底
        ground = wall_of(one["light"])
        cut.thumbnail((1200, 1200))                        # 手机屏幕三倍清晰度也够了，一张两三百 KB
        cut.save(out / f"{number}.webp", quality=80, method=6)
        look = cut.copy()
        look.thumbnail((460, 460))
        small = Image.new("RGB", look.size, ground)        # 给 AI 看的小图，底色跟封面一样
        small.paste(look, mask=look.getchannel("A"))
        small.save(out / f"{number}-small.webp", quality=80)
        share = Image.new("RGB", (1200, 630), ground)      # 链接发到聊天里时显示的图
        big = cut.copy()
        big.thumbnail((1100, 570))
        share.paste(big, ((1200 - big.width) // 2, (630 - big.height) // 2), big.getchannel("A"))
        share.save(out / f"{number}-share.jpg", quality=84)
        kept.append({**one, "file": str(out / f"{number}.webp"), "small": str(out / f"{number}-small.webp")})
        print(f"✅ {one['title'][:60]}，{one['date']}，{one['culture'][:40]}，亮度 {one['light']}{'，暖灰底' if ground == WALL else ''}")
    (out / "list.json").write_text(json.dumps(kept, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n留下 {len(kept)} 件。")


if __name__ == "__main__":
    main()
