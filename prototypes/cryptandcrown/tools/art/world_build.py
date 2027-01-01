"""Rebuilds the world art.   python tools/art/world_build.py                     everything: texture, grounds, packs, checks
                             python tools/art/world_build.py crypt               one pack (or: atlas, ground, check, crypt, graves, stonewell); several names are fine
Blender runs through the PC's one-heavy-job lock (playground/tools/browser-guard.cjs), so it waits its turn."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); GUARD = os.path.normpath(os.path.join(HERE, '../../../../tools/browser-guard.cjs')); PACKS = ('crypt', 'graves', 'stonewell')
BLENDER = os.environ.get('BLENDER', r'D:\Blender 5.2\blender.exe'); NODE = os.environ.get('NODE22', r'C:\Users\Radle\AppData\Local\nvm\v22.24.0\node.exe')
def blender(script, *args):
    r = subprocess.run([NODE, GUARD, 'run', '--', BLENDER, '--background', '--factory-startup', '--python-exit-code', '3', '--python', os.path.join(HERE, script), '--', *args], capture_output=True, text=True, encoding='utf8', errors='replace')
    skip = ('Blender ', 'Fra:', 'Saved:', 'Time:', 'INFO', 'Info:'); print('\n'.join(l for l in r.stdout.splitlines() if l.strip() and not l.startswith(skip) and ' | INFO' not in l and '| ' not in l[:14]))
    if r.returncode: print(r.stderr[-3000:]); sys.exit(f'{script} failed')
def main():
    want = sys.argv[1:] or ['atlas', 'ground', *PACKS, 'check']; py = lambda s, *a: subprocess.run([sys.executable, '-B', os.path.join(HERE, s), *a], check=True)
    if 'atlas' in want: py('world_atlas.py')
    if 'ground' in want: py('world_ground.py')
    packs = [p for p in PACKS if p in want]
    if packs: blender('world_pack.py', *packs)
    if 'check' in want: py('world_check.py')
if __name__ == '__main__': main()
