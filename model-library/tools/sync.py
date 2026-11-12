#!/usr/bin/env python3
"""Rebuild everything the Model Library page shows from what is on disk (safe to run more than once).

    python3 -I model-library/tools/sync.py

For every row of data/models.json: status/credits/tasks/bytes from runs/<id>/*/task.json + models/<id>.glb (so a
parallel build that raced on the JSON is put right), models/<id>.webp card picture from Meshy's thumbnail, and
ref/<id>/turnaround.webp (the PNGs stay local, git-ignored). data/spend.json is rebuilt from the task files too.
"""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = lambda *a: os.path.join(ROOT, *a)
cat = json.load(open(P('data', 'models.json')))
spend = []
for m in cat['models']:
    mid = m['id']
    tasks = {}
    for step in ('model', 'rig', 'anim', 'anim2'):
        try: t = json.load(open(P('runs', mid, step, 'task.json')))
        except FileNotFoundError: continue
        if t.get('status') == 'SUCCEEDED':
            tasks[step] = t['id']
            spend.append({'model': mid, 'step': step, 'credits': t.get('consumed_credits'), 'task_id': t['id']})
    glb = P('models', mid + '.glb')
    if tasks: m['tasks'] = tasks
    m['credits'] = sum(s['credits'] or 0 for s in spend if s['model'] == mid) or None
    if os.path.exists(glb):
        m['status'], m['glb'], m['bytes'] = 'ready', f'models/{mid}.glb', os.path.getsize(glb)
        thumb = P('runs', mid, 'model', 'thumbnail_url.png')
        if os.path.exists(thumb):
            im = Image.open(thumb).convert('RGB'); im.thumbnail((480, 480))
            c = Image.new('RGB', (480, 320), im.getpixel((2, 2))); im.thumbnail((480, 320))
            c.paste(im, ((480 - im.width) // 2, (320 - im.height) // 2)); c.save(P('models', mid + '.webp'), 'WEBP', quality=82)
    else:
        m['status'] = 'building' if tasks else 'planned'
    sheet = P('ref', mid, 'turnaround.png')
    if os.path.exists(sheet):
        im = Image.open(sheet).convert('RGB'); im.thumbnail((1200, 800)); im.save(P('ref', mid, 'turnaround.webp'), 'WEBP', quality=82)
json.dump(cat, open(P('data', 'models.json'), 'w'), indent=2); open(P('data', 'models.json'), 'a').write('\n')
json.dump({'_doc': 'Every Meshy job the Model Library paid for (rebuilt from runs/ by tools/sync.py).', 'total': sum(s['credits'] or 0 for s in spend), 'tasks': spend},
          open(P('data', 'spend.json'), 'w'), indent=1)
print('ready:', [m['id'] for m in cat['models'] if m['status'] == 'ready'], 'credits:', sum(s['credits'] or 0 for s in spend))
