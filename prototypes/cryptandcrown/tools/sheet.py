# Puts pictures of shots/page side by side: python tools/sheet.py out a b c d
import sys, os; from PIL import Image
D = os.path.join(os.path.dirname(__file__), '..', 'shots', 'page'); out, l = sys.argv[1], sys.argv[2:]; w = 800; im = [Image.open(os.path.join(D, k + '.png')).convert('RGB') for k in l]; im = [m.resize((w, int(w * m.height / m.width))) for m in im]; h = max(m.height for m in im); S = Image.new('RGB', (w * 2, h * ((len(l) + 1) // 2)))
for i, m in enumerate(im): S.paste(m, (i % 2 * w, i // 2 * h))
S.save(os.path.join(D, out + '.png'))
