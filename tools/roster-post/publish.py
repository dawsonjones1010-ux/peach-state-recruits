# Copy finished posts into the site repo: python3 -I publish.py slug1,slug2
import sys, os, json, shutil
from PIL import Image
OUT='/home/claude/batch/out'; REPO='/home/claude/live/repo'
for slug in sys.argv[1].split(','):
    d=os.path.join(OUT,slug)
    if not (os.path.exists(d+'/post.png') and os.path.exists(d+'/evidence.txt')): print('skip',slug); continue
    season=json.load(open(d+'/post.json'))['season']
    shutil.copy(d+'/evidence.txt', f'{REPO}/data/school-evidence/{slug}.txt')
    im=Image.open(d+'/post.png').convert('RGB')
    im.save(f'{REPO}/images/roster-breakdowns/{slug}-{season}.webp','WEBP',quality=86,method=6)
    im.save(f'{REPO}/images/roster-breakdowns/{slug}-{season}.jpg','JPEG',quality=86,optimize=True,progressive=True)
    print('published',slug,season)
