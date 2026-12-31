// The Long Road: what people say on the road, on their own. Each line has a test; the walk picks from those that fit right now.
import { here, has, member } from '../rules.js';
const L = [
  ['mara', () => 1, 'Drink some water, all of you. That\'s not a suggestion.'], ['mara', S => S.party.some(p => p.gone === 'dead'), 'I count us every hour. I keep getting the wrong number.'],
  ['tobin', () => 1, 'Hear that squeak? Me neither. You\'re welcome.'], ['tobin', S => S.wagon < 3, 'She\'s limping, my poor wagon. Can you not hear it?'], ['tobin', S => S.route[S.stop] === 'troll', 'I can smell water. I don\'t like it.'],
  ['sael', () => 1, 'Three deer, an hour ago. One of them was laughing at us.'], ['sael', S => S.stop >= 2, 'The birds have gone quiet. They do that before something.'], ['sael', S => S.stop >= 4, 'Do you hear the mountain?'],
  ['grukka', () => 1, 'If something jumps out, it\'s mine.'], ['grukka', S => S.stop >= 1, 'The map says left. I am very sure the map says left.'], ['grukka', S => S.flags.wolf, 'The wolf walks next to me. She has good taste.'],
  ['pip', () => 1, 'Anyone missing a button? No reason.'], ['pip', S => S.flags.thief === 'pip', 'What? Nothing. My pack\'s always been warm.'], ['pip', S => S.flags.egg, 'It blinked at me. Do eggs blink?'],
  ['rusk', () => 1, 'I once sold a man his own hat. He thanked me.'], ['rusk', S => S.coin <= 2, 'We are what my mother called "between fortunes".'], ['rusk', S => S.stop >= 3, 'You hear stories about this pass. I may have started some.'],
  ['hob', () => 1, 'That rock looks like my aunt.'], ['hob', () => 1, 'Are we there yet? I can wait a hundred years. I am only asking.'], ['hob', S => S.stop >= 3, 'The big one is turning over in bed.'],
  ['zeth', () => 1, 'Technically, this road is a wall that fell over. I can prove it.'], ['zeth', S => S.flags.egg, 'It\'s the right shape. It\'s exactly the right shape. Oh, my.'], ['zeth', S => S.flags.readDoor, '"Wake the child and you wake her." I do wish I hadn\'t read that.'],
];
export function banter(S, D, said, rand = Math.random) {
  const fit = L.filter(([id, test, text]) => has(S, id) && !said.has(text) && test(S)).map(([id, , text]) => [id, text]);
  const [a, b] = S.rivals, [c, d] = S.friends, n = id => D.byId[id].short;
  const add = (id, text) => { if (has(S, id) && !said.has(text)) fit.push([id, text], [id, text]); };
  if (has(S, a) && has(S, b)) { add(a, `Could ${n(b)} walk somewhere else? Like over there?`); add(b, `${n(a)} hums. All day. The same four notes.`); }
  if (has(S, c) && has(S, d)) { add(c, `${n(d)}, you take the soft side of the blanket tonight.`); add(d, `I'd follow ${n(c)} off a cliff. We nearly tested that once.`); }
  for (const p of here(S)) { if (p.trust <= -2) add(p.id, 'I used to know why I came.'); if (p.trust >= 2) add(p.id, 'Good road. Good company.'); if (p.hp === 1) add(p.id, 'I\'m fine. It only hurts when I walk.'); }
  if (S.food <= 2) add(here(S)[0].id, 'Has anyone eaten the leather yet? Is it any good?');
  if (!fit.length) return null; const pick = fit[Math.floor(rand() * fit.length)]; said.add(pick[1]); return { id: pick[0], text: pick[1] };
}
export const MOODS = { up: { kind: 'That was decent of us.', bold: 'Ha! That\'s how it\'s done.', careful: 'Sensible. Thank you.', greedy: 'Now we\'re talking.', trick: 'Oh, I do like working with you.', curious: 'Yes! Let\'s find out.', honest: 'Good. The truth.' },
  down: { cruel: 'That wasn\'t right.', trick: 'So we\'re liars now.', greedy: 'Was that worth it?', careful: 'Boring.' } };
export { member };
