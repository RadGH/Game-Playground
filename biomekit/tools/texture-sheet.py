# Biome Kit: contact sheet of the painted surfaces - before (shots/textures/before/) beside the current one tiled 2x2.
#   python biomekit/tools/texture-sheet.py biomekit biomekit/shots/textures/contact.png
import os,sys,json
from PIL import Image, ImageDraw
root=sys.argv[1]; out=sys.argv[2]
ids=list(json.load(open(os.path.join(root,'textures','index.json'))).keys())
S=192; W=140+S+2*S+20
sheet=Image.new('RGB',(W,len(ids)*(2*S+10)+30),(235,232,225)); d=ImageDraw.Draw(sheet)
d.text((140,8),'before (code-painted)',fill='black'); d.text((140+S+20,8),'after (fal FLUX dev, seamless) tiled 2x2',fill='black')
for r,i in enumerate(ids):
    y=30+r*(2*S+10); d.text((4,y+S),i,fill='black')
    b=os.path.join(root,'shots','textures','before',i+'.webp')
    if os.path.exists(b): sheet.paste(Image.open(b).convert('RGB').resize((S,S)),(140,y+S//2))
    else: d.text((150,y+S),'(new)',fill='black')
    a=Image.open(os.path.join(root,'textures',i+'.webp')).convert('RGB').resize((S,S))
    for dx in (0,1):
        for dy in (0,1): sheet.paste(a,(140+S+20+dx*S,y+dy*S))
sheet.save(out)
