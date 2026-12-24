"""不上网，拿假的清单试爬虫认不认得。用法：python tests/radar_test.py"""
import sys
from datetime import datetime, timezone
from email.utils import format_datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "radar"))
import radar
from urllib.parse import urlsplit
urlsplit_host = lambda url: urlsplit(url).netloc.encode()

now = format_datetime(datetime.now(timezone.utc))
rss = f"""\ufeff<?xml version="1.0"?><rss><channel><title>不要这个</title>
<item><title><![CDATA[<b>Fréttir</b> &amp;amp; veður]]></title><link>https://a.is/1</link><pubDate>{now}</pubDate></item>
<item><title>太旧了</title><link>https://a.is/2</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item>
<item><title>没有日期</title><link>https://a.is/3</link></item>
<item><title>坏链接</title><link>javascript:alert(1)</link></item></channel></rss>""".encode()
atom = b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom</title><link href="https://b.org/1"/><updated>2026-12-23T01:02:03Z</updated></entry></feed>"""
got = radar.read_rss(rss)
assert [x["title"] for x in got] == ["Fréttir & veður", "太旧了", "没有日期"], got
assert radar.read_rss(atom)[0]["link"] == "https://b.org/1"
radar.allowed = lambda url: True
radar.download = lambda url: rss
site = {"名字": "a", "RSS网址": "https://a.is/rss"}
assert [x["title"] for x in radar.visit(site)[1]] == ["Fréttir & veður", "没有日期"]
radar.download = lambda url: b"<html><body>not rss"
assert radar.visit(site)[2]
radar.download = lambda url: b'<!DOCTYPE x [<!ENTITY a "aaaa">]><rss>&a;</rss>'
assert "不该有" in radar.visit(site)[2]
radar.allowed = lambda url: False
assert radar.visit(site)[2] == "网站不让抓"
# 线索要带上网站的类；名单里没写类的，算时事新闻
import json, tempfile
radar.allowed = lambda url: True
radar.download = lambda url: rss
with tempfile.TemporaryDirectory() as d:
    Path(d, "sites.csv").write_text("名字,国家或地区,大洲,语言,RSS网址,类\na,冰岛,欧洲,冰岛语,https://a.is/rss,时事新闻\nb,美国,北美洲,英语,https://b.org/rss,艺术\nc,汤加,大洋洲,汤加语,https://c.to/rss,\n", encoding="utf-8")
    radar.HERE, out = Path(d), Path(d, "out.json")
    sys.argv = ["radar.py", str(out)]
    radar.download = lambda url: rss.replace(b"a.is", urlsplit_host(url)).replace("没有日期".encode(), urlsplit_host(url))  # 每家标题不一样，免得被当成重复的
    radar.main()
    got = json.loads(out.read_text(encoding="utf-8"))
    assert sorted({(x["site"], x["kind"]) for x in got}) == [("a", "时事新闻"), ("b", "艺术"), ("c", "时事新闻")], got
print("爬虫没问题")
