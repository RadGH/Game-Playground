"""Builds everything of the heroes, in order, and checks it: python tools/art/build_heroes.py [quick]   (about 5 minutes; quick skips the picture and the clips)"""
import os, subprocess, sys
D = os.path.dirname(os.path.abspath(__file__)); steps = ['atlas_heroes.py', 'champion.py', 'make.py', 'pack_heroes.py', 'check_heroes.py']
for s in steps[2:] if 'quick' in sys.argv else steps:
    print('==', s, flush=True)
    if subprocess.run([sys.executable, '-B', os.path.join(D, s)]).returncode: sys.exit(f'{s} found a problem (see above; README.md lists the known small faults)')
