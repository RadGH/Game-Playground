"""Packs the painted icons this game uses (Icon Kit, ours) into assets/icons.webp + js/ui/icon-map.js. python tools/icons.py"""
import os, json
from PIL import Image
K = '../../iconkit/layers/'; A = 'abilities/'
M = {  # name in the game -> picture
 'taunt': 'battle-roar', 'fury': 'blood-frenzy', 'w-crit': 'final-blow', 'skin': 'stone-skin', 'rage': 'rampage',
 'venom': 'venom-slash', 'crit': 'bullseye-target', 'r-nova': 'venom-storm', 'mark': 'eagle-eye', 'volley': 'arrow-rain',
 'bond': 'blood-pact', 'servants': 'raise-skeleton', 'strength': 'berserk', 'drain': 'drain-life', 'pact': 'grave-army',
 'speed': 'flurry', 'wind': 'wind-wing', 'terror': 'terror', 'dodge': 'shadow-clones', 'mend': 'mending-heart',
 'heal': 'heal', 'c-orbs': 'light-shield', 'burn': 'holy-fire', 'light': 'healing-light', 'ray': 'wrath-of-light',
 'orbs': 'mana-shield', 'fireball': 'fire-bolt', 'chain': 'chain-lightning', 'volcano': 'volcano', 'nova': 'fire-nova',
 'flow': 'trade-flow', 'vision': 'prophecy', 'rush': 'inner-speed', 'strike': 'gold-strike', 'factory': 'coin-swarm',
 'arrows': 'fire-arrow', 'rain': 'meteor-storm', 'spray': 'healing-bloom', 'shield': 'magic-ward', 'camp': 'cottage-hearth', 'call': 'rally-banner', 'skills': 'battle-stance', 'trade': 'item-quest-map',
 'devil': 'summon-imp', 'guardians': 'temple-guardians', 'chaos': 'meteor', 'storm': 'thunderstorm', 'wish': 'holy-nova', 'renewing': 'holy-avatar',
 'staff': 'staff-sweep', 'sword': 'perfect-cut', 'axe': 'felling-axe', 'hands': 'hundred-fists', 'bow': 'piercing-shot', 'magic': 'fire-storm', 'dagger': 'knife-fan', 'elemental': 'storm-eye',
 'rock': 'item-rock', 'wood': 'item-wood-log', 'iron': 'item-iron-ore', 'herb': 'item-herb', 'firestone': 'item-firestone', 'gem': 'item-gem', 'potion-heal': 'item-potion-heal', 'potion-mana': 'item-potion-mana', 'potion-shadow': 'item-potion-shadow', 'potion-speed': 'item-potion-speed', 'potion-life': 'item-potion-life',
 'gift-strength': 'item-gift-strength', 'gift-agility': 'item-gift-agility', 'gift-intelligence': 'item-gift-intellect', 'gift-power': 'item-gift-power', 'ward': 'item-healing-ward', 'scroll': 'item-scroll', 'horn': 'item-war-horn', 'map': 'item-quest-map', 'medicine': 'item-quest-medicine', 'magic-potion': 'item-quest-potion', 'statue': 'event-obelisk', 'book': '@item-tome-256',
 'armor': 'riveted-breastplate', 'helm': 'plumed-helm', 'weapon': 'whetstone-blade', 'claymore': 'giant-blade', 'wand': 'arcane-blast', 'q-slay': 'quest-slay', 'q-ambush': 'quest-ambush', 'q-defend': 'quest-defend', 'q-wagon': 'quest-wagon',
 'warrior': 'sweeping-blow', 'ranger': 'holy-arrow', 'necromancer': 'grasping-dead', 'monk': 'palm-strike', 'cleric': 'smite', 'wizard': 'flame-pillar', 'trader': 'trade-flow',
 'freelancer': 'marching-boot', 'builder': 'mason-trowel', 'general': 'plumed-helm', 'infantry': 'banner-spear', 'tanks': 'iron-wheel', 'airplanes': 'sky-balloon', 'defense': 'stone-rampart', 'collector': 'wheat-sheaf', 'hero': 'battle-stance', 'empire': 'castle-gate',
 'ev-storm': 'lightning-storm', 'ev-meteors': 'meteor', 'ev-quake': 'earthquake', 'ev-cold': 'blizzard', 'ev-drought': 'sun-lance', 'ev-fog': 'smoke-bomb', 'ev-darkMoon': 'dark-star', 'ev-harvest2': 'harvest-basket', 'ev-goldRush': 'coin-swarm', 'ev-omen': 'kind-omen', 'ev-treasure': 'item-gem', 'ev-caravan': 'quest-wagon', 'ev-choices': 'cottage-hearth', 'ev-bandits': 'knife-fan', 'ev-horde': 'stampede', 'ev-raid': 'war-cry', 'ev-great': 'rampage', 'ev-rebels': 'event-rebel-camp', 'ev-plague': 'plague-cloud', 'ev-babies': 'event-cradle', 'ev-obelisk': 'event-obelisk', 'ev-rats': 'event-rats', 'ev-pirates': 'chain-hook',
 'po-longShifts': 'brass-gear', 'po-warTax': 'gold-strike', 'po-festivals': 'battle-hymn', 'po-openGates': 'castle-gate', 'po-granaries': 'wheat-sheaf', 'po-scholarship': '@item-tome-256', 'po-masons': 'mason-trowel', 'po-conscription': 'marching-boot', 'po-drill': 'battle-stance', 'po-levy': 'banner-spear', 'po-medics': 'healing-totem', 'po-watch': 'beacon-tower',
 'go-wonder': 'temple-guardians', 'go-hill': 'rally-banner', 'go-crowns': 'holy-avatar', 'go-survive': 'time-bolt', 'go-score': 'star-dart', 'go-regicide': 'light-shield', 'go-emperor': 'terror',
 'ta-vigor': 'stout-heart', 'ta-blade': 'whirling-steel', 'ta-stone': 'dragonscale', 'ta-wind': 'wind-palm', 'ta-leech': 'blood-storm', 'ta-thorns': 'bone-spikes', 'ta-spark': 'static-field', 'ta-second': 'revive', 'ta-loot': 'junk-toss', 'ta-wolf': 'call-wolves', 'ta-bear': 'spirit-bear', 'ta-hawk': 'eagle-eye', 'ta-ride': 'charge', 'ta-portal': 'blink', 'ta-giant': 'giant-blade', 'ta-frost': 'deep-freeze', 'ta-fire': 'flame-wave', 'ta-sage': 'arcane-spin', 'ta-lead': 'rally-banner', 'ta-hunt': 'hunter-leap', 'ta-luck': 'kind-omen', 'ta-storm': 'bolt-storm', 'ta-mend': 'healing-song', 'ta-shadow': 'shadow-step',
}
S, N = 96, 12; names = list(M); rows = -(-len(names) // N); sheet = Image.new('RGB', (S * N, S * rows)); 
def pic(p):
    if p[0] != '@': return Image.open(K + A + p + '.webp').convert('RGB').resize((S, S), Image.LANCZOS)
    b = Image.new('RGB', (S, S), (62, 44, 26)); g = Image.open(K + 'codex/' + p[1:] + '.webp').convert('RGBA').resize((S - 8, S - 8), Image.LANCZOS); b.paste(g, (4, 4), g); return b
for i, n in enumerate(names): sheet.paste(pic(M[n]), (i % N * S, i // N * S))
sheet.save('assets/icons.webp', quality=86, method=6)
open('js/ui/icon-map.js', 'w', newline='\n').write('// Made by tools/icons.py: where each painted icon sits on assets/icons.webp\nexport const COLS = %d, ROWS = %d, AT = %s;\n' % (N, rows, json.dumps({n: i for i, n in enumerate(names)}).replace('"', "'")))
print(len(names), 'icons', os.path.getsize('assets/icons.webp') // 1024, 'KB')
