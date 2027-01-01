"""Rebuilds the art. python tools/art/build.py            everything: texture, skeletons, every pack, checks
                   python tools/art/build.py --only people one pack (or: atlas, rigs, check); several names are fine
Blender runs through the PC's one-heavy-job lock (tools/browser-guard.cjs), so it waits its turn."""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); GUARD = os.path.normpath(os.path.join(HERE, '../../../../tools/browser-guard.cjs'))
BLENDER = os.environ.get('BLENDER', r'D:\Blender 5.2\blender.exe'); NODE = os.environ.get('NODE22', r'C:\Users\Radle\AppData\Local\nvm\v22.24.0\node.exe')

def blender(script, *args):
    r = subprocess.run([NODE, GUARD, 'run', '--', BLENDER, '--background', '--factory-startup', '--python-exit-code', '3', '--python', os.path.join(HERE, script), '--', *args], capture_output=True, text=True, encoding='utf8', errors='replace')
    skip = ('Blender ', 'Fra:', 'Saved:', 'Time:', 'INFO', 'Info:'); print('\n'.join(l for l in r.stdout.splitlines() if l.strip() and not l.startswith(skip) and ' | INFO' not in l and '| ' not in l[:14]))
    if r.returncode: print(r.stderr[-3000:]); sys.exit(f'{script} failed')

def main():
    sys.path.insert(0, HERE); sys.dont_write_bytecode = True
    py = lambda s: subprocess.run([sys.executable, '-B', os.path.join(HERE, s)], check=True)
    only = sys.argv[sys.argv.index('--only') + 1:] if '--only' in sys.argv else None
    if not only or 'atlas' in only:
        L = os.path.join(HERE, 'atlas-layout.json'); old = open(L).read() if os.path.exists(L) else ''; py('atlas.py')
        new = json.load(open(L)); was = json.loads(old) if old else {}
        # tiles added in free places move nothing, so the packs that are there stay good
        if only and any(new[g].get(k) != v for g in ('strips', 'cells') for k, v in was.get(g, {'': 0}).items()): print('the places in the texture moved, so every pack is rebuilt'); only = None
    if not only or 'rigs' in only: py('rigs.py')
    import registry
    packs = [p for p in registry.PACKS if not only or p in only]
    if packs: blender('pack.py', *packs)
    if not only or 'check' in only: return subprocess.run([sys.executable, '-B', os.path.join(HERE, 'check.py')] + (packs if only else [])).returncode
if __name__ == '__main__': sys.exit(main())
