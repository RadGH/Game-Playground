"""Makes the bronze of the windows: python tools/ui/make.py [piece ...]. Blender pictures go to tools/ui/raw, the game's files to assets/ui. Waits for its turn (one heavy job at a time)."""
import os, subprocess, sys
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(H, 'raw'); OUT = os.path.join(H, '../../assets/ui'); GUARD = os.path.normpath(os.path.join(H, '../../../../tools/browser-guard.cjs')); os.makedirs(RAW, exist_ok=True); os.makedirs(OUT, exist_ok=True)
NODE = os.environ.get('NODE22', r'C:\Users\Radle\AppData\Local\nvm\v22.24.0\node.exe'); BL = os.environ.get('BLENDER', r'D:\Blender 5.2\blender.exe')
if sys.argv[1:] != ['pack']:
    r = subprocess.run([NODE, GUARD, 'run', '--', BL, '--background', '--factory-startup', '--python-exit-code', '3', '--python', os.path.join(H, 'forge.py'), '--', RAW, *sys.argv[1:]], capture_output=True, text=True, encoding='utf8', errors='replace'); print('\n'.join(l for l in r.stdout.splitlines() if l.startswith('UI')))
    if r.returncode: sys.exit((r.stdout + r.stderr)[-3000:])
t = 0
for f in sorted(os.listdir(RAW)):
    if f.endswith('.png'): o = os.path.join(OUT, f[:-4] + '.webp'); Image.open(os.path.join(RAW, f)).save(o, quality=86, method=6); t += os.path.getsize(o)
print(len(os.listdir(OUT)), 'pictures', t // 1024, 'KB')
