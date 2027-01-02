"""Rebuilds the art of act 3 (the snow).   python tools/art/snow_build.py                 everything: picture, grounds, packs, checks
                                       python tools/art/snow_build.py hearth        one part (atlas, ground, snow, hearth, hall, check); several names are fine
ART_SET=snow makes the shared tools (world_kit, world_pack, world_check, world_sheet) use snow-atlas.png, snow-layout.json and manifest-snow.json. Acts 1 and 2 are never touched."""
import os, subprocess, sys
os.environ['ART_SET'] = 'snow'; sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from world_build import blender
PACKS = ('snow', 'hearth', 'hall')
def main():
    want = sys.argv[1:] or ['atlas', 'ground', *PACKS, 'check']; py = lambda s, *a: subprocess.run([sys.executable, '-B', os.path.join(HERE, s), *a], check=True)
    if 'atlas' in want: py('snow_atlas.py')
    if 'ground' in want: py('snow_ground.py')
    packs = [p for p in PACKS if p in want]
    if packs: blender('world_pack.py', *packs)
    if 'check' in want: py('world_check.py', *packs)
if __name__ == '__main__': main()
