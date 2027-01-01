# Heroes: how the art is made

Ten heroes, their gear and weapons, one skeleton, 19 clips, one painted picture. Everything is made by the Python files in this folder: no Blender, no bought or downloaded models, no paid service. Needs Python 3.10 or newer with `numpy`, `numba` and `Pillow`.
(The `world_*.py` files are the scenery pack and have nothing to do with the heroes.)

## Rebuild

    python tools/art/build_heroes.py          all of it, about 5 minutes, ends with the checks
    python tools/art/build_heroes.py quick    shapes, packing and checks only (picture and clips unchanged)

Or step by step:

| Step | Makes |
|---|---|
| `atlas_heroes.py [tile ...]` | `assets/models/heroes-atlas.png` (2048, alpha = glow). With names it repaints only those tiles |
| `champion.py` | `rigs.json`, `rigs.bin`: skeleton and clips, with the coat and cape moved by a small cloth simulation |
| `make.py [name ...]` | the finished pieces in `cache/` (each built rich, then thinned to its triangle budget). With names only those pieces; a class name makes that hero's body, hair and beard |
| `pack_heroes.py` | `heroes.glb`, `manifest-heroes.json`, then runs `merge.py` |
| `merge.py` | joins all `manifest-*.json` into `manifest.json`; stops when two packs use the same id |
| `check_heroes.py [quick]` | bones, weights, budgets, and pieces sticking through each other at rest and in idle, run, walk, cast and channel clips (not swings, dodge or death). It ends with code 1 while any patch is above 9 cm2: five known small ones are, see below |
| `view.py ...` | contact sheets in `shots/art/`; the list is at the top of the file |

After a change to one piece: `make.py <piece>`, look with `view.py`, then `pack_heroes.py`. Change `champion.py` and everything must be made again only if the skeleton's rest pose moved.

## Where things are

`hk_math.py` small maths, `form.py` the mesh kit, `studio.py` shading and our own renderer, `slim.py` the thinning, `body.py` bodies, `faces.py` faces (one row of numbers per person), `hair.py`, `wear.py` cloth, belts, boots, collars and the surfaces to put things on, `arms_kit.py` weapon parts, `cast.py` Ysra and Osk, `others.py` the other eight, `gear_sets.py` the five steps of power, `weapons.py` weapons and off hands.

## Add a gear piece

1. Write a function in `gear_sets.py` (or `weapons.py`) under the `gear` decorator:

```python
@gear('thorn-belt', 'belt', (), tier=2, name='Thorn Belt')
def thorn_belt(b):                                   # b is 'w' or 'm'; called once for each body
    m = piece('thorn-belt')
    S = belt(m, b, 1.10, .060, .040, 'strap', ink('strap', '#5b3a22'))      # returns its surface
    with m.on(MID), front(m, S): buckle(m, .070, .060, 'copper', t=.008)     # front = the middle of a belt
    return m
```

   `slot` is helm, chest, gloves, boots, belt, main or off. `hides` lists the body parts it replaces (`CHEST`, `GLOVES`, `BOOTS`, `['hair']` for closed helms). `cls` limits it to one class, `fit=False` makes one shape for both bodies, `two=True` is a two-handed weapon, `clip` is the attack clip it likes.
2. Put things on a surface with `spot(S, a, t, lift)` and `m.at(place, turn)`. Coats (`on_skirt`) and shoulders (`on_shoulders`) have the front at 0, belts at .5.
3. Say which bones move a part with `with m.on(R.skirt):` and the like. Anything below the waist goes on `R.skirt`, or the legs will walk through it.
4. Distances off the body, in metres: trousers .004, coat .012 to .016, belts .036 to .050, shoulder pieces and hoods .030 and more. Keep this order and nothing pokes through.
5. Budgets are in `make.BUDGET`; `cast.TRIS` holds the exceptions.
6. `python tools/art/make.py thorn-belt`, then `view.py pieces belt`, `pack_heroes.py`, `check_heroes.py`.

A new hero: a row in `faces.FACES`, hair and class pieces in `others.py`, and one `rig_()` line with what he or she wears and `scale`.

## For the game

* `scale` of a hero is a list `[x, y, z]` in glTF axes (y up), on the whole figure: this is how the broad, tall and small people differ.
* `manifest-heroes.json`: gear has `slot`, `hides`, `fit` (`w` / `m` node names), and where it applies `class`, `tier` (1 to 5), `attack`, `twoHanded`. A hero has `hero: true`, `parts`, `wears`, `body`, `scale`.
* Upper and lower body can play different clips: bones from `split` on are the upper body; use `L[hips] * inverse(U[hips]) * U[bone]`.
* Hide the off-hand piece during `drink`.

## Known small faults

A boot tip shows through the inner front panel for a few frames of `cast1`, `swing1`, `swing2`, `stab` and `dodge` on long closed robes (Gravewalker Robe, Dawnhold Regalia), and the Dawnhold crown's hood sinks into its collar in `cast3`.
