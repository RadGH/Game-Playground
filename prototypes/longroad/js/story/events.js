// The Long Road: what happens at each stop. An event = { title, lines, options }; built fresh from the journey's state, so the same
// stop reads and offers differently by who is here, what is really going on and what was done before.
// Option: plain (certain), try (skill + dc; the player picks who), talent (one person's own way). tags = what people judge it by.
// Outcome: { text, fx, cue (what the scene does), next (another event), stay (same event goes on), end }.
import { here, member, land } from '../rules.js';
import { ctx, once as once1 } from './kit.js';
import { quests } from './camp.js';
import { ROADS1 } from './roads1.js';
import { ROADS2 } from './roads2.js';
import { ROADS3 } from './far.js';
import { ACT_EVENTS } from './acts.js';
import { DEBTS } from './debts.js';
import { MILES } from './miles.js';
import { SECRET_EVENTS, ENDINGS } from './secrets.js';
export { ENDINGS, ctx };

const once = (c, k, o) => once1(c, { ...o, id: k });
const locked = (c, t, label, need) => (c.who(t) ? null : { id: `locked-${t}`, locked: true, label, need });
/** Things on the road: which lands, what sort, and what you can see of it from a fork. */
export const ROADS = { ...ROADS1, ...ROADS2, ...ROADS3, family: { lands: [0, 1], kind: 'people', hint: 'A cart, not moving, and a child' }, merchant: { lands: [0, 1, 2], kind: 'help', hint: 'A striped awning' }, wolves: { lands: [1, 2], kind: 'trouble', hint: 'Howling, close by' }, troll: { lands: [1, 2], kind: 'trouble', hint: 'A bridge, and a hand-painted sign' } };
export function buildEvent(id, S, D) { const c = ctx(S, D), f = EVENTS[id] || quests[id] || (ROADS1[id] || ROADS2[id] || ROADS3[id] || ACT_EVENTS[id] || DEBTS[id] || MILES[id] || SECRET_EVENTS[id])?.f; if (!f) throw new Error(`no event ${id}`); const e = f(c); e.id = id; if (!e.enter && SECRET_EVENTS[id]?.enter) e.enter = SECRET_EVENTS[id].enter; e.options = e.options.filter(Boolean); const last = id === 'dragon' || id === 'fire' || !!SECRET_EVENTS[id] || ['bell', 'hush', 'quiet', 'dark'].includes(id); if (!last && !e.options.some(o => !o.locked && !o.skill && !o.cost)) e.options.push(BACK()); harden(e, id, S); return e; }
/** The further north, and the harder the way you chose, the higher the numbers and the worse the falls. At the very end nobody refuses you. */
function harden(e, id, S) { const w = WAYS[S.way] || WAYS.long, l = [0, 1, 2, 3, 2, 3, 2, 3][land(S)], last = id === 'dragon' || id === 'fire' || !!SECRET_EVENTS[id] || ['bell', 'hush', 'quiet', 'dark'].includes(id); for (const o of e.options) { if (last) o.final = true; if (!o.skill) continue; o.dc += w.dc[l]; if (w.hurt[l] && o.bad?.fx) o.bad.fx = o.bad.fx.map(f => (f[0] === 'hurt' && f[2] < 3 ? [f[0], f[1], f[2] + w.hurt[l]] : f)); } }
/** There is always a way out that needs nobody and costs nothing you must have. */
const BACK = () => ({ id: 'back', label: 'Back away, and find another way round', tags: ['careful'], ok: { text: 'You back away, smiling, and keep backing away. It costs you most of a day.', fx: [['food', -2], ['tale', 'We backed away, smiling, and went another way.']] } });
export const WAYS = { kind: { name: 'The kind road', text: 'Fuller sacks and better odds. For the story.', dc: [-2, -1, -1, 0], hurt: [0, 0, 0, 0], start: { food: 16, coin: 12 } }, long: { name: 'The long road', text: 'As it was meant to be. Not everyone comes home.', dc: [0, 1, 2, 2], hurt: [0, 0, 1, 1], start: { food: 10, coin: 7 } }, hard: { name: 'The hard road', text: 'Thin sacks, worse luck, deep snow.', dc: [2, 2, 3, 4], hurt: [0, 1, 1, 1], start: { food: 7, coin: 4 } } };

const EVENTS = {
  family(c) {
    const trap = c.lie('family'), nose = c.who('nose'), kind = c.likes('kind');
    return { title: 'A broken cart', place: 'family', lines: [
      ['mother', 'Please, stop! Our wheel split at dawn. My boy hasn\'t eaten since yesterday.'],
      kind && [kind, kind === 'hob' ? 'They are small. We should help small ones.' : 'We can\'t just drive past a child.'],
      !kind && c.likes('careful') && [c.likes('careful'), 'Slowly. People don\'t usually sit in the open out here.'],
    ].filter(Boolean), options: [
      once(c, 'look', { label: 'Study her story', skill: 'insight', dc: 12, tags: ['careful'],
        ok: { stay: true, text: trap ? '{who} leans in. "Her boots are clean. That wheel broke in mud, and there isn\'t a speck on her. And something moved behind those rocks."' : '{who} nods. "Look at the boy\'s hands. Those blisters are from pushing that cart. She\'s telling the truth."', fx: [['flag', 'knowsFamily', true]] },
        bad: { stay: true, text: '{who} looks for a long moment. "I honestly can\'t tell."' } }),
      nose && once(c, 'nose', { label: 'Take a quiet sniff', talent: nose, tags: [], ok: { stay: true, text: trap ? 'Rusk smiles at her and mutters through his teeth. "Lies. Lies and lamp oil. There are men behind those rocks."' : 'Rusk\'s ears go up. "Well, I\'ll be plucked. She means every word."', fx: [['flag', 'knowsFamily', true]] } }),
      { id: 'mend', label: 'Mend the wheel', skill: 'craft', dc: 11, tags: ['kind'],
        ok: trap ? { text: 'The wheel is fixed in minutes. It was never really broken. {who} looks up, and into the point of a spear.', cue: 'ambush', next: 'ambush' }
          : { text: 'The wheel turns true. The woman presses a bone whistle into {who}\'s hand. "My grandmother\'s. She said it calms anything with wings."', fx: [['gain', 'whistle'], ['debt', 'gift', 6], ['trust', 'who', 1], ['tale', '{who} mended a stranger\'s wheel, and was given a whistle.']], cue: 'thanks' },
        bad: trap ? { text: 'The wheel comes off in {who}\'s hands. So does the act. Two men step out from the rocks.', cue: 'ambush', next: 'ambush' }
          : { text: 'It holds, more or less, once {who} uses a spoke from our own wagon.', fx: [['wagon', -1], ['tale', '{who} gave up a spoke of our wagon for a stranger\'s.']], cue: 'thanks' } },
      { id: 'feed', label: 'Give them food', cost: { food: 3 }, tags: ['kind'],
        ok: trap ? { text: 'The boy eats like he means it. The woman stares at the bread, then at the rocks. "Go," she whispers. "Before they notice I\'m letting you." You see the spears as you roll by.', fx: [['flag', 'warned', true], ['trust', 'all', 1], ['tale', 'We fed a woman who had been sent to rob us. She let us go.']], cue: 'thanks' }
          : { text: 'They eat sitting in the road. She gives you the only thing she owns, a bone whistle. "It calms anything with wings. So my grandmother said."', fx: [['gain', 'whistle'], ['debt', 'gift', 6], ['tale', 'We fed a hungry family, and were given a whistle.']], cue: 'thanks' } },
      { id: 'scare', label: 'Draw steel and demand the truth', skill: 'might', dc: 13, tags: ['cruel', 'bold'],
        ok: trap ? { text: '{who} roars. Two men bolt out of the rocks and don\'t look back. They leave their packs behind.', fx: [['food', 3], ['tale', '{who} frightened off robbers before they could spring their trap.']], cue: 'flee' }
          : { text: 'The boy screams. There was no trap. They run into the hills and leave everything they own.', fx: [['trust', 'all', -1], ['tale', 'We drew steel on a mother and her child. There was no trap.']], cue: 'fleefamily' },
        bad: trap ? { text: 'The rocks answer. Two men with spears, and they are not frightened.', cue: 'ambush', next: 'ambush' }
          : { text: 'She steps in front of the boy and says nothing at all. {who} puts the blade away.', fx: [['trust', 'who', -1], ['tale', 'We threatened a family who only needed a wheel.']] } },
      { id: 'pass', label: 'Drive on', tags: ['careful', 'cruel'], ok: trap ? { text: 'You roll past. Behind you, two men stand up out of the rocks and throw down their spears in disgust.', fx: [['tale', 'We passed a broken cart, and the robbers behind it.']], cue: 'reveal' }
          : { text: 'She doesn\'t shout after you. That\'s the worst part.', fx: [['tale', 'We left a mother and her boy sitting in the road.']] } },
      locked(c, 'nose', 'Take a quiet sniff', 'Someone who can smell a lie'),
    ] };
  },
  ambush(c) { return { title: 'It was a trap', place: 'family', lines: [['bandit', 'Nobody has to get hurt. Food, coin, and that fine beast.'], c.has('grukka') && ['grukka', 'Somebody has to get hurt.']].filter(Boolean), options: [
    { id: 'fight', label: 'Fight them', skill: 'might', dc: 13, tags: ['bold'], ok: { text: '{who} breaks the first spear, then the second, then a nose. They limp away.', fx: [['food', 2], ['debt', 'robbers', 6], ['tale', '{who} beat two robbers on the open road.']], cue: 'flee' }, bad: { text: '{who} drives them off, but not before a spear finds a gap.', fx: [['hurt', 'who', 1], ['food', -1], ['tale', '{who} bled for our supper.']], cue: 'flee' } },
    { id: 'talk', label: 'Offer them a better story', skill: 'charm', dc: 13, tags: ['trick'], ok: { text: '{who} explains, very sadly, about the coughing sickness in the wagon. They back away. Then they run.', fx: [['tale', '{who} invented a plague and saved us from robbers.']], cue: 'flee' }, bad: { text: 'They listen politely, then take the coins anyway.', fx: [['coin', -3], ['tale', 'Robbers laughed at {who}, and took our coins.']], cue: 'flee' } },
    { id: 'behind', label: 'Slip behind them', skill: 'stealth', dc: 12, tags: ['trick'], ok: { text: 'They are still making threats when {who} taps one on the shoulder, holding both their purses.', fx: [['coin', 3], ['debt', 'robbers', 5], ['tale', '{who} robbed the robbers.']], cue: 'flee' }, bad: { text: 'A twig. Always a twig.', fx: [['hurt', 'who', 1], ['tale', '{who} stepped on a twig at the worst time.']], cue: 'flee' } },
    { id: 'pay', label: 'Throw them the food', cost: { food: 4 }, tags: ['careful'], ok: { text: 'They take the sacks and go. The boy looks back at you, once.', fx: [['tale', 'We paid robbers to leave us alone.']], cue: 'flee' } },
  ] }; },

  merchant(c) {
    const bad = c.lie('merchant'), nose = c.who('nose'), price = c.F.haggled ? 1 : 3;
    const buy = cost => (bad ? { fx: [['food', 4], ['flag', 'spoiled', true]], text: 'Six fine sacks go into the wagon. The merchant waves until you are out of sight, which is a long time to wave.' } : { fx: [['food', 6]], text: 'Six fat sacks of good grain, and an apple for the beast. Sometimes a bargain is just a bargain.' });
    const taleBuy = bad ? 'We bought cheap grain from a smiling man.' : 'We met an honest merchant, and nearly didn\'t believe it.';
    return { title: 'Far too cheap', place: 'merchant', lines: [['merchant', `Six sacks of grain! For you, only ${price} ${price === 1 ? 'coin' : 'coins'}. I\'m practically robbing myself.`], c.likes('greedy') ? [c.likes('greedy'), 'I like him. Buy it before he wakes up.'] : c.likes('careful') && [c.likes('careful'), 'Nobody sells grain that cheap out here.']].filter(Boolean), options: [
      once(c, 'check', { label: 'Look in the sacks', skill: 'survival', dc: 12, tags: ['careful'], ok: { stay: true, text: bad ? '{who} digs down past the top layer. "Good grain on top. Black rot underneath."' : '{who} lets it run through open fingers. "Dry, clean, this year\'s. It\'s good."', fx: [['flag', 'knowsGrain', true]] }, bad: { stay: true, text: '{who} chews a grain thoughtfully. "Tastes like... grain."' } }),
      nose && once(c, 'nose', { label: 'Ask him plainly, and sniff', talent: nose, tags: [], ok: { stay: true, text: bad ? '"Would you eat it?" asks Rusk. The merchant laughs a little too long. Rusk shakes his head at you.' : '"Why so cheap?" asks Rusk. "I\'m going home to my daughter\'s wedding, and sacks are heavy." Rusk looks almost disappointed. "It\'s true."', fx: [['flag', 'knowsGrain', true]] } }),
      !c.F.haggled && once(c, 'haggle', { label: 'Haggle', skill: 'charm', dc: 12, tags: ['trick'], ok: { stay: true, text: '{who} sighs, turns to go, and turns back. The price falls to 1 coin.', fx: [['flag', 'haggled', true]] }, bad: { stay: true, text: '"Three," says the merchant, who has done this before.' } }),
      { id: 'buy', label: 'Buy the grain', cost: { coin: price }, tags: ['greedy'], ok: { ...buy(), fx: [...buy().fx, ['tale', taleBuy]] } },
      { id: 'swap', label: 'Swap his purse for pebbles', skill: 'stealth', dc: 14, tags: ['trick', 'greedy'], ok: { text: 'He bows, delighted, to a caravan that paid him in gravel. {who} jingles.', fx: [['food', bad ? 4 : 6], bad ? ['flag', 'spoiled', true] : ['coin', 2], ['tale', '{who} paid a merchant in gravel.']] }, bad: { text: '"That\'s my hand," says the merchant. Something cracks across {who}\'s knuckles.', fx: [['hurt', 'who', 1], ['coin', -1], ['tale', '{who} was caught with a hand in the wrong purse.']] } },
      { id: 'pass', label: 'Wish him well and walk on', tags: ['careful'], ok: { text: '"Your loss!" he calls. You will never quite know.', fx: [['tale', 'We walked past the cheapest grain in the world.']] } },
      locked(c, 'nose', 'Ask him plainly, and sniff', 'Someone who can smell a lie'),
    ] };
  },

  ruin(c) {
    const lock = c.who('lock'), read = c.F.readDoor, bonus = read ? [['Read the warning', 4]] : [], dart = { hurt: [['hurt', 'who', 1]] };
    const open = (text, tale, extra = []) => ({ text, fx: [...extra, ['tale', tale]], cue: 'open', next: 'egg' });
    return { title: 'The sealed door', place: 'ruin', lines: [['', 'A stone door in the hillside, carved with a winged shape curled around something small. Warm air leaks from under it.'], c.has('zeth') && ['zeth', 'Eight hundred years old. At least. Please, please let me touch it.'], !c.has('zeth') && c.has('hob') && ['hob', 'The stone here is asleep. We should whisper.']].filter(Boolean), options: [
      once(c, 'read', { label: 'Read the carvings', skill: 'lore', dc: 12, tags: ['curious'], ok: { stay: true, text: '{who} traces the letters. "\'The mother sleeps under the mountain. Wake the child and you wake her.\' Oh, and there are darts. It mentions the darts."', fx: [['flag', 'readDoor', true]] }, bad: { stay: true, text: '"It\'s either a prayer," says {who}, "or a recipe."' } }),
      { id: 'pick', label: 'Work the lock', skill: 'craft', dc: 13, bonus, tags: ['curious'], ok: open('Something heavy rolls aside inside the wall. The door breathes out.', '{who} opened a door that had been shut for eight hundred years.'), bad: open('A click. The wrong click. Darts hiss from the wall, and then the door opens anyway.', '{who} found the darts the hard way.', dart.hurt) },
      { id: 'force', label: 'Break it down', skill: 'might', dc: 14, bonus, tags: ['bold'], ok: open('{who} hits it once. Eight hundred years of patience, gone in a second.', '{who} broke down a door older than kings.'), bad: open('The door gives. So does the ceiling, a little, onto {who}.', 'A very old ceiling fell on {who}.', dart.hurt) },
      lock && { id: 'lock', label: 'Let Pip have a minute alone with it', talent: lock, tags: ['greedy'], ok: open('"Done," says Pip, who had started before you asked.', 'Pip opened a sealed tomb in under a minute.') },
      { id: 'pass', label: 'Leave it shut', tags: ['careful'], ok: { text: 'Some doors are shut for a reason. As you walk away, you could swear you hear a heartbeat.', fx: [['flag', 'leftRelic', true], ['flag', 'doorShut', true], ['tale', 'We found a sealed door, and left it sealed.']] } },
      locked(c, 'lock', 'Leave the lock to an expert', 'Someone who can open any lock'),
    ] };
  },
  egg(c) {
    const thief = c.likes('greedy');
    return { title: 'Something warm', place: 'ruin', lines: [['', 'On a stone plinth sits an egg the size of a barrel. It glows, slowly, on and off. Like breathing.'], c.has('mara') ? ['mara', 'It\'s alive. Whatever it is, it\'s alive.'] : c.has('grukka') && ['grukka', 'Big omelette.'], thief && [thief, 'Do you know what someone would PAY for that?']].filter(Boolean), options: [
      { id: 'take', label: 'Take the egg with us', tags: ['greedy', 'curious'], ok: { text: 'It is heavier than it looks, and warmer. The hauler won\'t stop staring at it. Far away, very far away, the ground trembles.', fx: [['flag', 'relic', true], ['tale', 'We took the egg.']], cue: 'take' } },
      { id: 'leave', label: 'Leave it, and close the door', tags: ['careful', 'kind'], ok: thief ? { text: `You close the door on the glow. ${c.n(thief)} is the last one out, and is walking a little oddly.`, fx: [['flag', 'thief', thief], ['tale', 'We left the egg where it was. Or so we thought.']], cue: 'steal' } : { text: 'You close the door on the glow. Something in the hill seems to settle.', fx: [['flag', 'leftRelic', true], ['trust', 'all', 1], ['tale', 'We found an egg, and left it sleeping.']], cue: 'close' } },
    ] };
  },

  wolves(c) {
    const calm = c.who('calm');
    return { title: 'Yellow eyes', place: 'wolves', lines: [['', 'Three wolves step onto the road. The big pale one is limping. There is an iron trap closed on its leg.'], c.has('sael') ? ['sael', 'She isn\'t hunting. She\'s asking.'] : c.has('grukka') ? ['grukka', 'Get behind me.'] : [here(c.S)[0].id, 'Nobody run. Nobody run. Nobody run.']], options: [
      { id: 'free', label: 'Open the trap', skill: 'survival', dc: 13, fear: 'beasts', tags: ['kind', 'bold'], ok: { text: 'The iron snaps open. The wolf looks at {who} for a long time, then falls in beside the wagon as if she had always walked there.', fx: [['flag', 'wolf', true], ['tale', '{who} freed a wolf, and the wolf stayed.']], cue: 'free' }, bad: { text: 'The trap opens. So do the wolf\'s jaws, out of pain more than anger. She limps off, free.', fx: [['hurt', 'who', 1], ['tale', '{who} freed a wolf, and has the scar.']], cue: 'away' } },
      calm && { id: 'calm', label: 'Let Sael kneel down in front of her', talent: calm, tags: ['kind'], ok: { text: 'Sael says something in no language you know. The wolf lays its leg in her lap. When the wagon moves again, the wolf moves with it.', fx: [['flag', 'wolf', true], ['trust', calm, 1], ['tale', 'Sael spoke to a wolf, and it came with us.']], cue: 'free' } },
      { id: 'drive', label: 'Drive them off with fire', skill: 'might', dc: 11, fear: 'fire', tags: ['bold', 'cruel'], ok: { text: '{who} walks at them, swinging a burning branch. They melt into the trees.', fx: [['tale', '{who} drove wolves off with a burning branch.']], cue: 'away' }, bad: { text: 'The branch goes out. It is a very quiet moment, and then it isn\'t.', fx: [['hurt', 'who', 1], ['food', -1], ['tale', 'The wolves were not afraid of {who}.']], cue: 'away' } },
      { id: 'meat', label: 'Throw them some meat', cost: { food: 2 }, tags: ['careful', 'kind'], ok: { text: 'They eat. They leave. Later that night, something howls, and it almost sounds polite.', fx: [['tale', 'We shared our supper with wolves.']], cue: 'away' } },
      locked(c, 'calm', 'Speak to her gently', 'Someone animals trust'),
    ] };
  },

  troll(c) {
    const kin = c.who('stone'), S = c.S;
    return { title: 'The toll', place: 'troll', lines: [['troll', 'My bridge. Pay the toll. Three foods, or three shinies, or one goblin.'], c.has('pip') ? ['pip', 'He said foods first. Everyone heard him say foods first.'] : c.has('tobin') ? ['tobin', 'That\'s a long way down to a lot of water.'] : null].filter(Boolean), options: [
      { id: 'food', label: 'Pay in food', cost: { food: 3 }, tags: ['careful'], ok: { text: 'The troll counts to three, twice, to be sure. Then he bows, and you see he has combed his moss.', fx: [['tale', 'We paid a troll his toll.']], cue: 'aside' } },
      { id: 'coin', label: 'Pay in coins', cost: { coin: 3 }, tags: ['careful'], ok: { text: 'He eats the coins. You decide not to ask.', fx: [['tale', 'We watched a troll eat three coins.']], cue: 'aside' } },
      { id: 'riddle', label: 'Bet the toll on a riddle', skill: 'lore', dc: 12, tags: ['curious', 'trick'], ok: { text: '"What gets bigger the more you take away?" asks {who}. The troll thinks until the sun moves. "...Lunch?" It was a hole. He laughs so hard that he gives YOU food.', fx: [['food', 2], ['tale', '{who} beat a troll at riddles.']], cue: 'aside' }, bad: { text: 'The troll answers before {who} has finished asking. He has lived under this bridge a long time.', fx: [['food', -4], ['tale', 'A troll beat {who} at riddles.']], cue: 'aside' } },
      { id: 'sneak', label: 'Hide everyone under the canvas and roll across', skill: 'stealth', dc: 14, tags: ['trick'], ok: { text: '"Empty wagon," mutters the troll, as it goes by on its own. "Lucky wagon."', fx: [['tale', '{who} got a whole caravan past a troll in plain sight.']], cue: 'aside' }, bad: { text: 'Somebody sneezes. The troll pulls a wheel off to look inside.', fx: [['wagon', -2], ['tale', 'Somebody sneezed on the troll\'s bridge.']], cue: 'aside' } },
      { id: 'fight', label: 'Fight the troll', skill: 'might', dc: 16, fear: 'water', tags: ['bold', 'cruel'], ok: { text: '{who} ducks the first swing and puts everything into the second. The troll goes over the edge. After a long time, there is a splash.', fx: [['trust', 'all', 1], ['flag', 'song', 'who'], ['tale', '{who} threw a troll off his own bridge.']], cue: 'fall' }, bad: { text: 'The troll picks {who} up, considers, and puts {who} down again. Hard.', fx: [['hurt', 'who', 2], ['wagon', -1], ['tale', 'A troll put {who} down. Hard.']], cue: 'aside' } },
      kin && { id: 'kin', label: 'Let Hob say hello', talent: kin, tags: ['honest'], ok: { text: '"Cousin," says Hob. "COUSIN," says the troll, and cries a little. He waves you over, then grips Hob\'s arm. "The lid is loose, cousin. She is waking."', fx: [['trust', kin, 1], ['flag', 'trollWarned', true], ['tale', 'Hob met a cousin under a bridge.']], cue: 'aside' } },
      locked(c, 'stone', 'Greet him as family', 'Someone made of stone'),
    ] };
  },

  dragon(c) {
    const S = c.S, F = c.F, thief = F.thief && c.has(F.thief) ? F.thief : null, own = !!F.relic, zeth = c.who('dragon'), honest = thief && member(S, thief).trust >= 1;
    const peace = (text, tale, fx = []) => ({ text, fx: [...fx, ['flag', 'end', 'peace'], ['tale', tale]], cue: 'bow', end: true });
    const burn = text => ({ text, cue: 'fire', next: 'fire' });
    return { title: 'The mother', place: 'dragon', lines: [
      ['dragon', own || thief ? 'I SMELL MY CHILD ON YOU.' : F.leftRelic ? 'MY CHILD SLEEPS. YOUR SCENT IS ON ITS DOOR.' : 'WHO WALKS ON MY ROOF?'],
      thief && (honest ? [thief, 'It\'s me. I took it. I\'m sorry. It\'s in my pack. You trusted me and I took it.'] : [lowestOther(S, thief), 'Child? What child? ...Why is nobody answering?']),
      !thief && [here(S)[here(S).length - 1].id, own ? 'Give it back. Give it back right now.' : 'Nobody told me about the size.'],
    ].filter(Boolean), options: [
      (own || honest) && { id: 'return', label: 'Give back the egg', tags: ['honest', 'kind'], ok: peace('You carry it out in both arms and set it on the warm stone. The dragon curls around it, and the whole valley hears her purr. Then she looks at you, and steps aside.', 'We gave a mother back her child.') },
      thief && !honest && { id: 'demand', label: '"Which of you has it?"', skill: 'insight', dc: 10, tags: ['honest'], ok: peace(`Nobody speaks. {who} looks slowly along the line, and stops. ${c.n(thief)} opens the pack without a word, and light pours out.`, `${c.n(thief)} had stolen the egg. We gave it back in time.`, [['flag', 'thief', null]]), bad: burn('Everyone looks at everyone. The dragon does not have that kind of patience.') },
      own && { id: 'lie', label: '"What egg?"', skill: 'charm', dc: 16, tags: ['trick'], ok: { text: '{who} points north with a perfectly steady hand. "Men with a wagon. This morning." The dragon goes. The mountain goes quiet. In the back of the wagon, the shell cracks.', fx: [['flag', 'end', 'hatch'], ['tale', '{who} lied to a dragon, and she believed it.']], cue: 'goaway', end: true }, bad: burn('The egg picks that moment to chirp.') },
      zeth && { id: 'speak', label: 'Zeth speaks to her in Dragon', only: zeth, skill: 'lore', dc: 12, tags: ['curious'], ok: peace(own || thief ? 'It sounds like stones being sorted. The dragon goes very still. "NOBODY HAS SAID MY NAME," she says, "IN EIGHT HUNDRED YEARS." The egg goes home, and nobody burns.' : 'It sounds like stones being sorted. The dragon goes very still. "NOBODY HAS SAID MY NAME," she says, "IN EIGHT HUNDRED YEARS."', 'Zeth said a dragon\'s name out loud, and got it right.', [['flag', 'thief', null], ['flag', 'relic', false]]), bad: burn('Zeth says it perfectly, except for one word. It was an important word.') },
      c.thing('whistle') && { id: 'whistle', label: 'Blow the bone whistle', skill: 'charm', dc: 8, tags: ['curious'], ok: peace('One thin note. The dragon\'s eyes half close. Someone hummed that to her once, before there were roads.', 'A stranger\'s whistle sang a dragon calm.', [['flag', 'thief', null], ['flag', 'relic', false]]), bad: burn('It makes a noise like a duck.') },
      !own && !thief && { id: 'honest', label: 'Tell her the truth', skill: 'charm', dc: F.leftRelic ? 6 : 12, tags: ['honest'], ok: peace(F.leftRelic ? '"We found your child. We closed the door again." She lowers her great head until you can see yourself in her eye. "THEN PASS," she says. "AND BE WARM."' : '"We\'re only passing through," says {who}. "So were all of you," says the dragon, almost sadly. She lets you.', 'We told a dragon the truth, and she let us by.'), bad: burn('"SO SAID THE LAST ONES," says the dragon.') },
      { id: 'sneak', label: 'Slip past in the dust', skill: 'stealth', dc: 14, tags: ['careful', 'trick'], ok: { text: '{who} leads everyone wide through the dust, one hand on the next shoulder. Behind you, she is still talking to the place where you were.', fx: [['flag', 'end', 'slip'], ['tale', '{who} led us past a dragon in the dust.']], cue: 'slip', end: true }, bad: burn('A wheel squeaks. A head the size of the wagon turns.') },
      { id: 'stand', label: 'Stand in front of her', skill: 'might', dc: 17, fear: 'fire', tags: ['bold'], ok: { text: '{who} walks out alone, plants both feet, and does not move. The dragon breathes in. Then, slowly, she laughs. "GO ON, THEN, LITTLE WALL."', fx: [['flag', 'end', 'stand'], ['flag', 'song', 'who'], ['trust', 'all', 1], ['tale', '{who} stood in front of a dragon and did not move.']], cue: 'bow', end: true }, bad: burn('{who} stands. The dragon is impressed, and does it anyway.') },
      locked(c, 'dragon', 'Speak to her in Dragon', 'Someone who speaks Dragon'),
    ] };
  },
  fire(c) {
    const out = [['flag', 'end', 'fire']];
    return { title: 'Run', place: 'dragon', lines: [[here(c.S)[0].id, 'THE WAGON\'S ON FIRE! Why is the wagon on fire?']], enter: [['wagon', -1]], options: [
      { id: 'run', label: 'Lead everyone through the gap', skill: 'survival', dc: 12, tags: ['careful'], ok: { text: '{who} finds the one line through the broken mountain that isn\'t burning. You come out black with soot, and laughing.', fx: [...out, ['tale', '{who} found the way through the fire.']], cue: 'run', end: true }, bad: { text: 'You make it. Not all of you make it well.', fx: [['hurt', 'who', 1], ['hurt', 'any', 1], ...out, ['tale', 'We ran through dragon fire.']], cue: 'run', end: true } },
      { id: 'bait', label: 'Send someone to draw her away', skill: 'stealth', dc: 13, fear: 'fire', tags: ['bold'], ok: { text: '{who} runs the wrong way, yelling every insult ever invented. The fire follows. An hour later {who} walks into camp with no eyebrows.', fx: [...out, ['trust', 'who', 1], ['tale', '{who} insulted a dragon and lived.']], cue: 'run', end: true }, bad: { text: '{who} runs the wrong way, yelling. The fire follows. You wait at the far side until dark.', fx: [['hurt', 'who', 9], ...out, ['tale', '{who} drew the dragon away from us.']], cue: 'run', end: true } },
      { id: 'dump', label: 'Throw everything off the wagon and go', tags: ['careful'], ok: { text: 'Sacks, coins, the good kettle. The wagon leaps forward, light as a leaf. Everyone lives.', fx: [['food', -99], ['coin', -99], ...out, ['tale', 'We gave the fire everything we owned, and nobody we loved.']], cue: 'run', end: true } },
    ] };
  },
};
const lowestOther = (S, id) => (here(S).filter(p => p.id !== id).sort((a, b) => a.trust - b.trust)[0] || here(S)[0]).id;
