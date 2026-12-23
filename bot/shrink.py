"""
把下载来的照片压缩成适合手机看的大小和格式，存在自己网站上，页面不用再去别人的网站拿。

最长的一边缩到 1280 像素（手机屏幕三倍清晰度也够），存成 WebP，质量 80。一张一般 100 到 250 KB。
去过底的（带透明的）照片保留透明。

封面和左右滑的照片另外多存一份小图（img/s/ 里同名的 .webp，最长边 560，质量 55，一般 20 KB 左右）。
网慢的时候页面先显示小图，大图下完再换上。

用法：python3 bot/shrink.py 照片1 照片2 ……        压缩
      python3 bot/shrink.py --small 照片1 照片2 ……  给已经压好的照片出一份小图
每张打印压缩后的文件名。名字变了（比如 .jpg 变 .webp），原来的文件会删掉。
要先装：pip install pillow
"""

import sys
from pathlib import Path

from PIL import Image, ImageOps

LONG = 1280
QUALITY = 80
SMALL_LONG = 560
SMALL_QUALITY = 55
Image.MAX_IMAGE_PIXELS = 60_000_000   # 再大就不要了


def shrink(path):
    path = Path(path)
    with Image.open(path) as picture:
        picture = ImageOps.exif_transpose(picture)        # 手机拍的照片可能是横着存的
        clear = picture.mode in ("RGBA", "LA", "PA") or (picture.mode == "P" and "transparency" in picture.info)
        picture = picture.convert("RGBA" if clear else "RGB")
        picture.thumbnail((LONG, LONG), Image.LANCZOS)
        out = path.with_suffix(".webp")
        temp = out.with_name(out.stem + ".tmp.webp")
        picture.save(temp, "WEBP", quality=QUALITY, method=6)
    if path.suffix.lower() == ".webp" and temp.stat().st_size >= path.stat().st_size:
        temp.unlink()                                     # 原来的已经够小了，留着原来的
        return path
    temp.replace(out)
    if out != path:
        path.unlink()
    return out


def small_of(path):
    """img/abc.webp 的小图是 img/s/abc.webp。页面 index.html 里用的是同一个规则。"""
    path = Path(path)
    return path.parent / "s" / (path.stem + ".webp")


def small(path):
    """给封面照片多存一份小图，网慢时先显示。"""
    path = Path(path)
    out = small_of(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(path) as picture:
        clear = picture.mode in ("RGBA", "LA", "PA") or (picture.mode == "P" and "transparency" in picture.info)
        picture = picture.convert("RGBA" if clear else "RGB")
        picture.thumbnail((SMALL_LONG, SMALL_LONG), Image.LANCZOS)
        picture.save(out, "WEBP", quality=SMALL_QUALITY, method=6)
    return out


if __name__ == "__main__":
    names = sys.argv[1:]
    if names[:1] == ["--small"]:          # 只出小图，原图不动（比如博物馆去过底的照片，已经压好了）
        for one in names[1:]:
            print(small(one))
    else:
        for one in names:
            print(shrink(one))
