"""
把下载来的照片压缩成适合手机看的大小和格式，存在自己网站上，页面不用再去别人的网站拿。

最长的一边缩到 1280 像素（手机屏幕三倍清晰度也够），存成 WebP，质量 80。一张一般 100 到 250 KB。
去过底的（带透明的）照片保留透明。

用法：python3 bot/shrink.py 照片1 照片2 ……
每张打印压缩后的文件名。名字变了（比如 .jpg 变 .webp），原来的文件会删掉。
要先装：pip install pillow
"""

import sys
from pathlib import Path

from PIL import Image, ImageOps

LONG = 1280
QUALITY = 80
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


if __name__ == "__main__":
    for one in sys.argv[1:]:
        print(shrink(one))
