# Frames a screenshot for the Zoom App Marketplace gallery (1200 x 780, a caption on top, brand navy).
# Usage: python3 scripts/zoom-gallery-frame.py <screenshot> <out.png> "<caption>" [left,top,right,bottom crop]
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
src, out, caption = sys.argv[1], sys.argv[2], sys.argv[3]
crop = tuple(int(x) for x in sys.argv[4].split(",")) if len(sys.argv) > 4 else None
W, H = 1200, 780
NAVY = (11, 53, 88)
bg = Image.new("RGB", (W, H), (234, 241, 249))
d = ImageDraw.Draw(bg)
font = ImageFont.truetype("/usr/share/fonts/opentype/inter/InterDisplay-Medium.otf", 36)
d.text((W // 2, 62), caption, font=font, fill=NAVY, anchor="mm")
shot = Image.open(src).convert("RGB")
if crop: shot = shot.crop(crop)
maxw, maxh = W - 120, H - 140
s = min(maxw / shot.width, maxh / shot.height)
shot = shot.resize((int(shot.width * s), int(shot.height * s)), Image.LANCZOS)
x, y = (W - shot.width) // 2, 112 + (maxh - shot.height) // 2
# soft shadow + rounded corners
r = 14
mask = Image.new("L", shot.size, 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, shot.width - 1, shot.height - 1], r, fill=255)
sh = Image.new("L", (W, H), 0); ImageDraw.Draw(sh).rounded_rectangle([x, y + 6, x + shot.width, y + shot.height + 6], r, fill=90)
sh = sh.filter(ImageFilter.GaussianBlur(14))
bg.paste(Image.new("RGB", (W, H), (180, 196, 214)), (0, 0), sh)
bg.paste(shot, (x, y), mask)
bg.save(out, optimize=True)
print(out, shot.size)
