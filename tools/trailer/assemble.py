"""Puts a trailer together: each shot with its words, the phone in its body, joined on exact frames, with the mix.
   D:/tools/trailer-py/Scripts/python tools/trailer/assemble.py girderfall [tall] [--shots]   (--shots: redo only the joining)
Out: trailers/<game>/<game>-trailer-<cut>.mp4 (H.264 + AAC, plays everywhere) and a small one for phones and links."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
game = sys.argv[1]; cut = 'tall' if 'tall' in sys.argv else 'wide'; HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.abspath(f'{HERE}/../../../trailers/{game}')
FF = os.environ.get('FFMPEG', 'D:/tools/ffmpeg/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe'); C = json.load(open(f'{W}/titles-{cut}/cut.json')); T = C['T']; X, Y = C['W'], C['H']; P = f'{W}/parts-{cut}'; os.makedirs(P, exist_ok=True)
F = lambda t: round(t * 60)
ENC = ['-c:v', 'hevc_nvenc', '-preset', 'p5', '-rc', 'constqp', '-qp', '14', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
def run(a): r = subprocess.run([FF, '-v', 'error', '-y', *a], capture_output=True, text=True); assert r.returncode == 0, r.stderr[-1500:]
def words(v, first, a, b, inp):   # lay the words of film time a..b over [v]; returns the filter and the last label
    out = []
    for t in C['titles']:
        if t['to'] <= a + .01 or t['at'] >= b - .01: continue
        i = first + len(inp) // 6; s, e = t['at'] - a, t['to'] - a; inp += ['-loop', '1', '-framerate', '60', '-i', f"{W}/titles-{cut}/{t['id']}.png"]
        x = f"{round(X * t['x'] - (t['w'] / 2 if t['centre'] else X * .018))}"; y = f"{round(Y * t['y'] - t['h'] / 2)}"; k = f"pow(1-min(1\\,max(0\\,(t-{s:.3f})/0.28))\\,3)"
        if t['from'] == 'left': x = f"{x}-{round(X * .05)}*{k}"
        if t['from'] == 'up': y = f"{y}+{round(Y * .03)}*{k}"
        out.append(f"[{i}:v]format=rgba,fade=in:st={max(0, s):.3f}:d={0.5 if t['from'] == 'fade' else 0.13}:alpha=1{f',fade=out:st={e - .15:.3f}:d=0.15:alpha=1' if e < b - a - .05 else ''}[w{i}];[{v}][w{i}]overlay=x='{x}':y='{y}':enable='between(t,{s - .001:.3f},{e:.3f})':eval=frame:shortest=0[o{i}]"); v = f'o{i}'
    return out, v
def part(p):
    id, a, b, src = p; n = F(b) - F(a); inp = []; pre = []
    if src == 'phone':
        q = C['phone']; big = f'{W}/phone/%04d.jpg'; base = ['-framerate', '60', '-i', big, '-loop', '1', '-framerate', '60', '-i', f'{W}/titles-{cut}/phone-mask.png', '-loop', '1', '-framerate', '60', '-i', f'{W}/titles-{cut}/phone-body.png']; first = 3
        px = f"{round(X * (.5 if cut == 'tall' else .69) - q['w'] / 2)}"; py = f"({round(Y * (.6 if cut == 'tall' else .5) - q['h'] / 2)}+{round(Y * .9)}*pow(1-min(1\\,t/0.42)\\,4)-{round(Y * .008)}*t)"
        pre = [f"[0:v]split[p][q];[q]crop=iw:iw*{Y}/{X}*{'0.72' if cut == 'wide' else '1'}:0:ih*0.35,scale={X}:{Y},gblur=sigma={X // 60},eq=brightness=-0.16:saturation=1.1,setsar=1[bg];[p]scale={q['w']}:{q['h']}[ps];[1:v]format=gray[mk];[ps][mk]alphamerge[pm];[bg][2:v]overlay=x={px}-{q['pad']}:y='{py}-{q['pad']}':eval=frame[b1];[b1][pm]overlay=x={px}:y='{py}':eval=frame[v0]"]; v = 'v0'
    elif src == 'black': base = ['-f', 'lavfi', '-i', f'color=c=0x07080a:s={X}x{Y}:r=60']; first, v = 1, '0:v'
    else: base = ['-i', f'{W}/shots-{cut}/{id}.mp4']; first, v = 1, 't0'; pre = ["[0:v]tpad=stop_mode=clone:stop=4[t0]"]
    f, last = words(v, first, a, b, inp)
    if id == 'title': f.append(f"[{last}]fade=out:st={b - a - .35:.3f}:d=0.3[z]"); last = 'z'
    if id == 'end': f.append(f"[{last}]fade=out:st={b - a - .5:.3f}:d=0.5[z]"); last = 'z'
    run([*base, *inp, '-filter_complex', ';'.join([*pre, *f, f'[{last}]format=yuv420p[out]']), '-map', '[out]', '-frames:v', str(n), '-r', '60', *ENC, f'{P}/{id}.mp4']); print(id, n, flush=True)
parts = [(s['id'], s['at'], s['at'] + s['dur'], 'shot') for s in C['shots']] + [('phone', T['brk'], next(s['at'] for s in C['shots'] if s['id'] == 'dominoes'), 'phone'), ('end', T['end'] - 1, T['end'] + 2.4, 'black')]; parts.sort(key=lambda p: p[1])
for p, q in zip(parts, parts[1:]): assert F(p[2]) == F(q[1]), (p, q)
only = [a for a in sys.argv[2:] if a in {p[0] for p in parts}]
if '--shots' not in sys.argv:
    with ThreadPoolExecutor(3) as ex: list(ex.map(part, [p for p in parts if not only or p[0] in only]))
open(f'{P}/list.txt', 'w').write('\n'.join(f"file '{p[0]}.mp4'" for p in parts))
if "--parts" in sys.argv: sys.exit()
out = f'{W}/{game}-trailer-{cut}'; src = ['-f', 'concat', '-safe', '0', '-i', f'{P}/list.txt', '-i', f'{W}/mix.wav', '-map', '0:v', '-map', '1:a', '-shortest', '-movflags', '+faststart', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']
AUD = ['-c:a', 'aac', '-b:a', '256k', '-ar', '48000']
if cut == 'wide': run([*src, '-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-b:v', '36M', '-maxrate', '60M', '-bufsize', '80M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', *AUD, f'{out}-4k.mp4'])
run([*src, *(['-vf', 'scale=1920:1080:flags=lanczos'] if cut == 'wide' else []), '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-maxrate', '9M', '-bufsize', '14M', '-pix_fmt', 'yuv420p', *AUD, f'{out}-1080.mp4']); 
if cut == 'wide': run(['-i', f'{out}-1080.mp4', '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-maxrate', '3500k', '-bufsize', '6M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{out}-720.mp4'])   # phones
print('done', {k: round(os.path.getsize(f'{out}{k}.mp4') / 1e6, 1) for k in (['-4k', '-1080', '-720'] if cut == 'wide' else ['-1080'])})
