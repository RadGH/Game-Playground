"""Packs the painted icons this game uses (Icon Kit, ours) into assets/icons.webp + js/ui/icon-map.js. python tools/icons.py"""
import os, json
from PIL import Image
K = '../../iconkit/layers/'; A = 'abilities/'
M = {
 # skills
 'spark': 'lightning-dash', 'fireball': 'fire-bolt', 'chain': 'chain-lightning', 'nova': 'frost-nova', 'lance': 'frost-arrow', 'blink': 'blink', 'firewall': 'fire-wall', 'orbs': 'ball-lightning', 'shield': 'mana-shield', 'meteors': 'meteor-storm',
 'bonedart': 'bone-spikes', 'servants': 'raise-skeleton', 'bonespear': 'bone-spear', 'burst': 'corpse-explosion', 'drain': 'drain-life', 'plague': 'plague-cloud', 'mark': 'curse-cloud', 'armor': 'bone-armour', 'golem': 'temple-guardians', 'march': 'grave-army',
 'hack': 'cleave', 'whirl': 'whirlwind', 'slam': 'earth-splitter', 'leap': 'leap-strike', 'roar': 'war-cry', 'axe': 'dancing-blade', 'temper': 'blood-frenzy', 'hew': 'felling-axe', 'grit': 'stone-skin', 'giant': 'rampage',
 'mace': 'holy-strike', 'shieldthrow': 'shield-bash', 'hallow': 'consecrate', 'mend': 'heal', 'charge': 'holy-charge', 'hammer': 'divine-hammer', 'valor': 'battle-hymn', 'steady': 'magic-ward', 'bulwark': 'stone-rampart', 'dawn': 'wrath-of-light',
 'shoot': 'scatter-shot', 'fan': 'multi-shot', 'trap': 'snare-trap', 'hawk': 'eagle-eye', 'hop': 'silent-leap', 'hail': 'volley', 'long': 'piercing-shot', 'powder': 'explosive-arrow', 'eye': 'omen-bolt', 'sky': 'arrow-rain',
 'cuts': 'hundred-cuts', 'knives': 'knife-fan', 'step': 'shadow-dash', 'vial': 'poison-bomb', 'vanish': 'smoke-bomb', 'dance': 'shadow-slash', 'coat': 'venom-slash', 'pop': 'venom-storm', 'twin': 'shadow-clones', 'night': 'knife-storm',
 'claws': 'dragon-claw', 'thorns': 'thorn-blast', 'pounce': 'pounce', 'roots': 'entangle', 'bearslam': 'spirit-bear', 'wolves': 'call-wolves', 'pelts': 'bear-form', 'hailstones': 'ice-storm', 'thunder': 'rolling-thunder', 'hunt': 'wolf-form',
 'fists': 'hundred-fists', 'palm': 'wind-palm', 'kick': 'flying-kick', 'sweep': 'staff-sweep', 'seven': 'palm-strike', 'calm': 'mending-heart', 'open': 'battle-stance', 'bell': '%bell', 'still': 'stasis', 'winds': 'tornado',
 'wrench': 'light-hammer', 'turret': 'sentry-turret', 'flask': 'flask-grenade', 'scrap': 'junk-toss', 'mines': 'clockwork-bolt', 'coil': 'static-field', 'brass': 'riveted-breastplate', 'oil': 'brass-gear', 'jump': 'flame-dash', 'gun': 'powder-keg',
 'black': 'dark-wave', 'imps': 'summon-imp', 'rift': 'earthquake', 'brand': 'death-mark', 'price': 'blood-pact', 'hooks': 'chain-hook', 'fiend': '%fiend', 'deal': 'blood-storm', 'door': 'shadow-leap', 'gate': 'demon-gate',
 # stones, web, hired help
 'strength': 'berserk', 'flow': 'storm-eye', 'speed': 'wind-wing', 'vision': 'prophecy', 'volley': 'hunter-leap', 'burn': 'holy-fire', 'venom': 'venom-slash', 'crit': 'bullseye-target', 'call': 'rally-banner', 'light': 'healing-light', 'storm': 'thunderstorm', 'heart': 'stout-heart', 'gold': 'coin-swarm', 'heal': 'heal',
 # shrines, windows
 'might': 'battle-roar', 'haste': 'inner-speed', 'guard': 'light-shield', 'regen': 'healing-bloom', 'warm': 'cottage-hearth', 'bag': 'harvest-basket', 'skills': 'arcane-blast', 'web': 'star-dart', 'hero': 'plumed-helm', 'map': 'item-quest-map', 'portal': 'demon-gate', 'merc': 'banner-spear', 'smith': 'whetstone-blade', 'quest': 'item-scroll', 'dodge': 'marching-boot', 'potion': 'item-potion-heal', 'book': '@item-tome-256', 'revive': 'revive',
}
S, N = 128, 10; names = list(M); rows = -(-len(names) // N); sheet = Image.new('RGB', (S * N, S * rows))
def pic(p):
    if p[0] == '%': return Image.open(f'tools/own-icons/{p[1:]}.png').convert('RGB').resize((S, S), Image.LANCZOS)
    if p[0] != '@': return Image.open(K + A + p + '.webp').convert('RGB').resize((S, S), Image.LANCZOS)
    b = Image.new('RGB', (S, S), (62, 44, 26)); g = Image.open(K + 'codex/' + p[1:] + '.webp').convert('RGBA').resize((S - 8, S - 8), Image.LANCZOS); b.paste(g, (4, 4), g); return b
bad = [p for p in M.values() if p[0] not in '@%' and not os.path.exists(K + A + p + '.webp')]
if bad: raise SystemExit('missing ' + ' '.join(bad))
for i, n in enumerate(names): sheet.paste(pic(M[n]), (i % N * S, i // N * S))
sheet.save('assets/icons-new.webp', quality=88, method=6)
import hashlib
FILE = 'icons-%s.webp' % hashlib.sha1(open('assets/icons-new.webp', 'rb').read()).hexdigest()[:8]; os.replace('assets/icons-new.webp', 'assets/' + FILE)  # the sheet before this one stays: pages already open still use it
os.makedirs('js/ui', exist_ok=True)
open('js/ui/icon-map.js', 'w', newline='\n').write('// Made by tools/icons.py: where each painted icon sits on assets\nexport const FILE = \'%s\', COLS = %d, ROWS = %d, AT = %s;\n' % (FILE, N, rows, json.dumps({n: i for i, n in enumerate(names)}).replace('"', "'")))
print(len(names), 'icons', os.path.getsize('assets/' + FILE) // 1024, 'KB')
