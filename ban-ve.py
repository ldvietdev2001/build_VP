"""PDF hướng dẫn lắp (Canva, mỗi trang 1 bước) -> thư mục bài trên model.zero1.id.vn:
   ban-ve.json (tiêu đề + vị trí từng trang trong trang.bin), trang.bin (các ảnh webp nối liền), anh-bia.webp
   python3 mohinh/ban-ve.py <pdf> <thu-muc-ra> "<ma>" <bai> "<ten>"
"""
import sys, os, io, json, glob, subprocess, tempfile
from PIL import Image, ImageStat

pdf, out, ma, bai, ten = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5]
os.makedirs(out, exist_ok=True)
tmp = tempfile.mkdtemp()
subprocess.run(['pdftoppm', '-scale-to-x', '1600', '-scale-to-y', '-1', '-png', pdf, f'{tmp}/p'], check=True)
fs = sorted(glob.glob(f'{tmp}/p-*.png'), key=lambda f: int(f.rsplit('-', 1)[1][:-4]))


def xoa_o(im):  # tô trắng ô linh kiện (viền xanh tím) ở góc phải trên
    import numpy as np
    a = np.asarray(im).astype(int); h, w = a.shape[:2]
    r, g_, b = a[..., 0], a[..., 1], a[..., 2]
    m = (b > 110) & (r < 90) & (g_ < 90) & (b - r > 50)
    m[int(h * 0.3):, :] = False; m[:, :int(w * 0.55)] = False
    ys, xs = np.nonzero(m)
    if len(xs) < 50: return im
    im = im.copy(); from PIL import ImageDraw as D
    D.Draw(im).rectangle((xs.min() - 6, ys.min() - 6, xs.max() + 6, ys.max() + 6), fill='white')
    return im


def toi(im):  # trang gần như toàn nền xanh navy (bìa / Thank you)
    s = ImageStat.Stat(im.convert('L').resize((64, 50)))
    return s.mean[0] < 70


def cat_day(im):  # bỏ dải navy cuối trang
    w, h = im.size
    px = im.load()
    y = h - 1
    while y > h * 0.85 and all(px[x, y][0] < 50 and px[x, y][2] > 50 for x in (w // 4, w // 2, 3 * w // 4)):
        y -= 1
    return im.crop((0, 0, w, y + 1)) if y < h - 1 else im


ims = [Image.open(f).convert('RGB') for f in fs]
while len(ims) > 2 and toi(ims[-1]):  # bỏ trang Thank you cuối
    ims.pop()
buf, trang = bytearray(), []
for i, im in enumerate(ims):
    if i > 0:
        im = cat_day(im)
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=72, method=6)
    trang.append([len(buf), b.tell(), im.width, im.height])
    buf += b.getvalue()
open(f'{out}/trang.bin', 'wb').write(buf)

# ảnh bìa: trang cuối (mô hình hoàn chỉnh) cắt sát nội dung, đặt giữa khung 4:3 nền trắng
last = xoa_o(cat_day(ims[-1]))
g = last.convert('L').point(lambda v: 255 if v < 235 else 0)
w, h = last.size
from PIL import ImageDraw
d = ImageDraw.Draw(g)
d.rectangle((0, int(h * 0.9), w, h), fill=0)                 # dòng tên tác giả cuối trang
d.rectangle((int(w * 0.55), 0, w, int(h * 0.24)), fill=0)    # ô linh kiện góc phải trên
bb = g.getbbox() or (0, 0, w, h)
c = last.crop(bb)
W, H = 640, 480
s = min(W * 0.9 / c.width, H * 0.9 / c.height)
c = c.resize((max(1, int(c.width * s)), max(1, int(c.height * s))), Image.LANCZOS)
bia = Image.new('RGB', (W, H), 'white')
bia.paste(c, ((W - c.width) // 2, (H - c.height) // 2))
bia.save(f'{out}/anh-bia.webp', 'WEBP', quality=82, method=6)

json.dump({'h1': f'{ma} · Bài {bai} – {ten}', 'ma': ma, 'bai': bai, 'ten': ten,
           'nguon': os.path.basename(pdf), 'trang': trang}, open(f'{out}/ban-ve.json', 'w'), ensure_ascii=False)
print(f'{os.path.basename(out)}: {len(trang)} trang (bìa + {len(trang) - 1} bước), {len(buf) / 1e6:.1f}MB')
