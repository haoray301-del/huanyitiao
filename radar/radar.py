"""
选题雷达：每天去各国的当地媒体，把最近的标题抓回来，给 AI 当选题线索。

只拿标题、日期和链接，不拿文章内容。只用 Python 自带的工具，不用安装别的东西。

想加一家网站：在 sites.csv 里加一行就行，不用改这个文件。
想试一下：    python radar/radar.py
"""

import csv
import html
import json
import random
import re
import sys
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).parent          # 这个文件所在的文件夹
DAYS = 14                             # 只要最近两周的。小媒体更新慢，太短就抓不到
EACH = 10                             # 每家最多拿几条，免得一家独大
MAX_SIZE = 3_000_000                  # 一个网页最多读 3 MB，防止读到怪东西
NAME = "huanyitiao-radar"             # 我们的名字，老老实实告诉网站是谁来了
AGENT = NAME + "/1.0 (+https://github.com/haoray301-del/huanyitiao)"


def download(url):
    """打开一个网址，把内容拿回来。"""
    ask = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/rss+xml, application/xml, text/xml, */*"})
    with urllib.request.urlopen(ask, timeout=20) as reply:
        return reply.read(MAX_SIZE)


def allowed(url):
    """看网站的 robots.txt 让不让我们来。网站说不行，就不去。"""
    site = urlsplit(url)
    rules = urllib.robotparser.RobotFileParser()
    try:
        text = download(f"{site.scheme}://{site.netloc}/robots.txt").decode("utf-8", "ignore")
    except Exception:
        return True                   # 没有这个文件，就是没有限制
    rules.parse(text.splitlines())
    return rules.can_fetch(NAME, url)


def clean(text, most=160):
    """去掉标题里的网页代码和多余的空格。"""
    text = html.unescape(html.unescape(text or ""))
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()[:most]


def read_date(text):
    """各家写日期的格式不一样，两种常见的都试一下。认不出来就返回 None。"""
    text = (text or "").strip()
    for way in (parsedate_to_datetime, lambda t: datetime.fromisoformat(t.replace("Z", "+00:00"))):
        try:
            day = way(text)
            return day if day.tzinfo else day.replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return None


def short(tag):
    """'{http://...}title' 这种长名字，只留最后的 'title'。"""
    return tag.rsplit("}", 1)[-1].lower()


def read_rss(data):
    """RSS 就是一张给程序看的清单。把里面每一条的标题、链接、日期拿出来。"""
    data = data.lstrip(b"\xef\xbb\xbf \r\n\t")
    if b"<!ENTITY" in data[:5000]:    # 正经的清单不会有这个，有就是想捣乱
        raise ValueError("清单里有不该有的东西")
    found = []
    for item in ET.fromstring(data).iter():
        if short(item.tag) not in ("item", "entry"):
            continue
        one = {"title": "", "link": "", "date": None}
        for part in item:
            name = short(part.tag)
            if name == "title" and not one["title"]:
                one["title"] = clean("".join(part.itertext()))
            elif name == "link" and not one["link"]:
                one["link"] = (part.get("href") or part.text or "").strip()
            elif name in ("pubdate", "published", "updated", "date") and not one["date"]:
                one["date"] = read_date(part.text)
        if one["title"] and one["link"].startswith("http"):
            found.append(one)
    return found


def visit(site):
    """去一家网站，返回（这家网站，抓到的标题，出了什么问题）。"""
    url = site["RSS网址"].strip()
    try:
        if not allowed(url):
            return site, [], "网站不让抓"
        items = read_rss(download(url))
    except Exception as problem:
        return site, [], f"{type(problem).__name__}: {problem}"[:90]
    oldest = datetime.now(timezone.utc) - timedelta(days=DAYS)
    fresh = [one for one in items if one["date"] is None or one["date"] > oldest]
    if not fresh:
        return site, [], f"有 {len(items)} 条，但都是旧的" if items else "清单是空的"
    return site, fresh[:EACH], ""


def main():
    with open(HERE / "sites.csv", encoding="utf-8") as file:
        sites = list(csv.DictReader(file))

    # 同时去 10 家，不用一家一家等
    with ThreadPoolExecutor(10) as team:
        results = list(team.map(visit, sites))

    clues, seen = [], set()
    print("| 网站 | 地区 | 结果 |\n|---|---|---|")
    for site, items, problem in results:
        print(f"| {site['名字']} | {site['国家或地区']} | {'❌ ' + problem if problem else f'✅ {len(items)} 条'} |".replace("\n", " "))
        for one in items:
            if one["title"].lower() in seen:
                continue
            seen.add(one["title"].lower())
            clues.append({
                "site": site["名字"], "place": site["国家或地区"], "region": site["大洲"], "lang": site["语言"],
                "kind": (site.get("类") or "时事新闻").strip(), "title": one["title"], "link": one["link"],
                "date": one["date"].strftime("%Y-%m-%d") if one["date"] else "",
            })

    random.shuffle(clues)             # 打乱，免得 AI 老挑最前面那几家
    good = sum(1 for _, items, _ in results if items)
    print(f"\n去了 {len(sites)} 家，{good} 家有新标题，一共 {len(clues)} 条线索。")

    # 如果说了存到哪里，就存下来给机器人用
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(clues, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
