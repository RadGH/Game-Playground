// The Long Road: the night camp. Two jobs before dark, then one scene cast from the people who are here: the thief is found out,
// someone packs to leave, two people quarrel, or two people dance.
import { here, member, lowest, worst } from '../rules.js';

export const quests = {
  camp(c) {
    const S = c.S, left = 2 - (c.F.jobs || 0), hurt = here(S).some(p => p.hp < c.D.byId[p.id].hp), heal = c.who('heal'), fix = c.who('fix'), job = [['flag', 'jobs', (c.F.jobs || 0) + 1]];
    const o = (k, x) => (c.done(k) ? null : { ...x, id: k });
    const after = left > 1 ? { stay: true } : { next: 'night' };
    const sick = c.F.spoiled && !c.F.sickDone;
    return { title: left > 1 ? 'Camp: time for two jobs' : 'Camp: time for one more', place: 'camp', enter: sick ? [['food', -3], ['hurt', 'any', 1], ['flag', 'sickDone', true], ['tale', 'The cheap grain was black with rot underneath.']] : null,
      lines: [sick ? ['', 'Half the merchant\'s grain is rotten underneath. Someone found out by eating it.'] : ['', c.F.wolf ? 'The fire catches. The wolf lies down exactly between the food and everybody else.' : 'The fire catches. For the first time today, nobody is looking over their shoulder.'],
        S.food <= 2 && [here(S)[0].id, 'There\'s not much left in the sacks. Just so you know.']].filter(Boolean),
      options: [
        hurt && heal && o('heal', { label: 'Mara treats everyone', talent: heal, tags: ['kind'], ok: { ...after, text: 'Mara works her way round the fire with hot water and no nonsense.', fx: [...job, ['heal', 'all', 1]] } }),
        hurt && !heal && o('tend', { label: 'Tend the worst wound', skill: 'lore', dc: 10, tags: ['kind'], ok: { ...after, text: 'It\'s not pretty, but it\'s clean. {who} ties it off with a strip of good shirt.', fx: [...job, ['heal', 'worst', 2]] }, bad: { ...after, text: '{who} does their best. It will leave a story, at least.', fx: job } }),
        S.wagon < 3 && fix && o('fix', { label: 'Tobin sees to the wagon', talent: fix, tags: ['careful'], ok: { ...after, text: 'You wake to hammering. Tobin hasn\'t slept, and he has never looked happier.', fx: [...job, ['wagon', 3]] } }),
        S.wagon < 3 && !fix && o('mend', { label: 'Mend the wagon', skill: 'craft', dc: 10, tags: ['careful'], ok: { ...after, text: '{who} knocks the last peg home. It will roll.', fx: [...job, ['wagon', 2]] }, bad: { ...after, text: '{who} fixes one thing and breaks another.', fx: job } }),
        o('hunt', { label: 'Go and find supper', skill: 'survival', dc: 11, fear: 'dark', tags: ['bold'], ok: { ...after, text: '{who} walks out of the dark with two rabbits and a lot of mushrooms.', fx: [...job, ['food', 4]] }, bad: { ...after, text: '{who} comes back with wet feet and one turnip.', fx: [...job, ['food', 1]] } }),
        o('story', { label: 'Tell a story by the fire', skill: 'charm', dc: 11, tags: ['kind'], ok: { ...after, text: 'By the end, even the hauler is leaning in. {who} takes a bow.', fx: [...job, ['trust', 'all', 1]] }, bad: { ...after, text: '{who} forgets the ending. The ending was the good part.', fx: job } }),
        o('listen', { label: `Sit with ${c.n(lowest(S).id)} and listen`, tags: [], ok: { ...after, secret: lowest(S).id, text: `${c.n(lowest(S).id)} looks at the fire for a long time. "${c.D.byId[lowest(S).id].secret}"`, fx: [...job, ['trust', lowest(S).id, 2], ['flag', 'secret', lowest(S).id]] } }),
      ] };
  },
  night(c) {
    const S = c.S, low = lowest(S), thief = c.F.thief && c.has(c.F.thief) ? c.F.thief : null, both = p => p.every(c.has), n = c.n;
    if (low.trust <= -2) return { title: 'Someone is packing', place: 'camp', cast: [low.id], lines: [[low.id, 'Don\'t get up. I was hoping you\'d all be asleep.'], ['', `${n(low.id)} has a pack on, and a hand on the hauler's rope.`]], options: [
      { id: 'ask', label: 'Ask them to stay', skill: 'charm', dc: 12, not: low.id, tags: ['kind'], ok: { text: `${'{who}'} doesn't argue, just moves over and leaves a space at the fire. After a while, ${n(low.id)} sits down in it.`, fx: [['trust', low.id, 3], ['tale', `${n(low.id)} nearly left in the night. {who} made room by the fire.`]], cue: 'sit' }, bad: { text: `"You're kind," says ${n(low.id)}. "It isn't you." It is a very quiet morning.`, fx: [['leave', low.id], ['tale', `${n(low.id)} left in the night.`]], cue: 'leave' } },
      { id: 'pack', label: 'Give them food for the road', cost: { food: 2 }, tags: ['kind'], ok: { text: `${n(low.id)} stares at the bundle. "You're making this difficult." Then goes, looking back twice.`, fx: [['leave', low.id], ['trust', 'all', 1], ['tale', `${n(low.id)} left us, and we parted well.`]], cue: 'leave' } },
      { id: 'order', label: '"Nobody leaves. Sit down."', tags: ['cruel', 'bold'], ok: { text: `${n(low.id)} sits. Nobody sleeps much.`, fx: [['trust', low.id, -1], ['tale', `We made ${n(low.id)} stay.`]], cue: 'sit' } },
    ] };
    if (thief) return { title: 'A light in the pack', place: 'camp', cast: [thief], lines: [['', `Long after midnight, ${n(thief)}'s pack is glowing. On, and off. Like breathing.`], [thief, 'I can explain. I can\'t, actually. But I was going to share.']], options: [
      { id: 'forgive', label: '"Thank you for telling the truth."', tags: ['kind', 'honest'], ok: { text: `${n(thief)} had been ready for shouting. The egg goes in the wagon, wrapped in ${n(thief)}'s own blanket.`, fx: [['flag', 'thief', null], ['flag', 'egg', true], ['trust', thief, 2], ['tale', `${n(thief)} had stolen the egg. We forgave it.`]] } },
      { id: 'shame', label: 'Wake everyone and show them', tags: ['cruel', 'honest'], ok: { text: 'Nobody says anything, which is worse. The egg goes in the wagon.', fx: [['flag', 'thief', null], ['flag', 'egg', true], ['trust', thief, -2], ['tale', `We shamed ${n(thief)} in front of everyone.`]] } },
      { id: 'quiet', label: 'Say nothing, and go back to sleep', tags: ['trick'], ok: { text: 'You lie awake watching the light go on and off. So, you realise, does someone else.', fx: [['tale', `We knew ${n(thief)} had the egg, and said nothing.`]] } },
    ] };
    const pair = both(S.rivals) && (S.nightMood === 'rivals' || !both(S.friends)) ? S.rivals : null;
    if (pair) { const [a, b] = pair; return { title: 'Raised voices', place: 'camp', cast: pair, lines: [[a, `You were asleep on watch, ${n(b)}. Again.`], [b, `I was resting my eyes. Ask anyone. Don't ask ${n(a)}.`]], options: [
      { id: 'a', label: `Side with ${n(a)}`, tags: [], ok: { text: `${n(a)} nods. ${n(b)} moves a blanket to the other side of the wagon.`, fx: [['trust', a, 1], ['trust', b, -2], ['tale', `We took ${n(a)}'s side against ${n(b)}.`]] } },
      { id: 'b', label: `Side with ${n(b)}`, tags: [], ok: { text: `${n(b)} grins. ${n(a)} doesn't.`, fx: [['trust', b, 1], ['trust', a, -2], ['tale', `We took ${n(b)}'s side against ${n(a)}.`]] } },
      { id: 'share', label: 'Put them on watch together', skill: 'insight', dc: 11, tags: ['trick'], ok: { text: 'You find them at dawn, back to back, both snoring. They deny everything.', fx: [['trust', a, 1], ['trust', b, 1], ['tale', `${n(a)} and ${n(b)} stopped hating each other. Mostly.`]] }, bad: { text: 'You are woken at two in the morning by a pan hitting a head.', fx: [['trust', a, -1], ['trust', b, -1], ['tale', `${n(a)} and ${n(b)} should not share a watch.`]] } },
    ] }; }
    const [a, b] = both(S.friends) ? S.friends : here(S).slice(0, 2).map(p => p.id);
    if (!b) return { title: 'A quiet night', place: 'camp', lines: [['', `Only ${n(a)} is left to talk to. You talk until the fire is low.`]], options: [{ id: 'sleep', label: 'Sleep', tags: [], ok: { text: 'Morning comes anyway.', fx: [['trust', a, 1]] } }] };
    return { title: 'Music', place: 'camp', cast: [a, b], dance: true, lines: [['', `Someone has found a fiddle in the wagon. ${n(a)} is pretending not to know the steps. ${n(b)} is pretending not to notice.`], [b, 'Well? It isn\'t going to dance itself.']], options: [
      { id: 'dance', label: 'Get everyone up to dance', tags: ['bold', 'kind'], ok: { text: 'It is not good dancing. It goes on until the stars turn.', fx: [['trust', 'all', 1], ['tale', `${n(a)} and ${n(b)} danced until the stars turned.`]], cue: 'dance' } },
      { id: 'rest', label: 'Send everyone to bed', tags: ['careful'], ok: { text: 'Sensible. You all wake rested, and a little sorry.', fx: [['heal', 'all', 1], ['tale', 'Someone found a fiddle. We went to bed.']] } },
    ] };
  },
};
export { member, worst };
