# Puts pictures side by side for a look: python tools/sheet.py out.png height a.png b.png ...
import sys; from PIL import Image
o, h, *f = sys.argv[1:]; h = int(h); im = [Image.open(x).convert('RGB') for x in f]; im = [i.resize((round(i.width * h / i.height), h), 1) for i in im]; s = Image.new('RGB', (sum(i.width + 6 for i in im), h)); x = 0
for i in im: s.paste(i, (x, 0)); x += i.width + 6
s.save(o)
