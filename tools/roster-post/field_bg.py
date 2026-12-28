# Make the field background for a roster post: crop a photo of the school's own baseball field to 1080x1350 and save it light.
# python3 -I field_bg.py <photo file> <out/slug dir> <photo host, e.g. ukathletics.com> [focus_x 0-1] [focus_y 0-1]
# Writes <dir>/field.jpg (about 100-200 KB, soft, for behind the one-page graphic) and <dir>/field_full.jpg (sharp, for the carousel
# cover), and adds "field", "fieldFull" + "fieldCredit" to <dir>/meta.json, so rebuild.py puts them in post.json.
# The photo must come from the school's official athletics site and show the field (wide shot of the diamond, stands or outfield wall).
import json, os, sys
from PIL import Image, ImageFilter

src, d, host = sys.argv[1], sys.argv[2], sys.argv[3]
fx = float(sys.argv[4]) if len(sys.argv) > 4 else .5
fy = float(sys.argv[5]) if len(sys.argv) > 5 else .5
W, H = 1080, 1350
im = Image.open(src).convert('RGB')
if im.width < 700 or im.height < 450: sys.exit(f'photo too small ({im.width}x{im.height}); find a bigger one')
s = max(W / im.width, H / im.height)
im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
x = round((im.width - W) * fx); y = round((im.height - H) * fy)
im = im.crop((x, y, x + W, y + H)).filter(ImageFilter.GaussianBlur(1.2))  # slight blur hides upscaling and keeps text readable
out = os.path.join(d, 'field.jpg')
im.save(out, 'JPEG', quality=72, optimize=True, progressive=True)
# Sharp copy for the carousel cover: the original, only ever shrunk (never blown up or blurred), saved at high quality.
full = Image.open(src).convert('RGB')
if full.width > 2160: full = full.resize((2160, round(full.height * 2160 / full.width)), Image.LANCZOS)
out_full = os.path.join(d, 'field_full.jpg'); full.save(out_full, 'JPEG', quality=93, optimize=True, subsampling=0)
m = json.load(open(os.path.join(d, 'meta.json')))
m['fieldFull'] = out_full; m['field'] = out; m['fieldCredit'] = host.replace('https://', '').replace('http://', '').split('/')[0]
json.dump(m, open(os.path.join(d, 'meta.json'), 'w'))
print('field.jpg', os.path.getsize(out) // 1024, 'KB')
