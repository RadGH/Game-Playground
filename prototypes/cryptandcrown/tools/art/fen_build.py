"""Rebuilds the art of act 2 (the fen).   python tools/art/fen_build.py                 everything: picture, grounds, packs, checks
                                       python tools/art/fen_build.py reedholm        one part (atlas, ground, fen, reedholm, sluice, check); several names are fine
ART_SET=fen makes the shared tools (world_kit, world_pack, world_check, world_sheet) use fen-atlas.png, fen-layout.json and manifest-fen.json. Act 1 is never touched."""
import os, subprocess, sys
os.environ['ART_SET'] = 'fen'; sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from world_build import blender
PACKS = ('fen', 'reedholm', 'sluice')
def main():
    want = sys.argv[1:] or ['atlas', 'ground', *PACKS, 'check']; py = lambda s, *a: subprocess.run([sys.executable, '-B', os.path.join(HERE, s), *a], check=True)
    if 'atlas' in want: py('fen_atlas.py')
    if 'ground' in want: py('fen_ground.py')
    packs = [p for p in PACKS if p in want]
    if packs: blender('world_pack.py', *packs)
    if 'check' in want: py('world_check.py', *packs)
if __name__ == '__main__': main()
