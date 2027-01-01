"""Joins every assets/models/manifest-*.json into manifest.json. Two packs may not use the same id. python tools/art/merge.py"""
import glob, json, os
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/models'))
def main():
    al = {}
    for f in sorted(glob.glob(os.path.join(OUT, 'manifest-*.json'))):
        d = json.load(open(f, encoding='utf8')); twice = set(d) & set(al); assert not twice, f'{os.path.basename(f)}: ids already used by another pack: {sorted(twice)}'; al.update(d)
    with open(os.path.join(OUT, 'manifest.json'), 'w', newline='\n') as f: f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in al.items()) + '\n}\n')
    print('manifest.json:', len(al), 'ids')
if __name__ == '__main__': main()
