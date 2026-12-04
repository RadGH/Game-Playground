// Schedule Kit — the default data (a plain data module so a game server can import it without reading files).
// A game passes its own copy (or a changed one) as `data` to shared/schedule.js. README: schedulekit/README.md.
//
// Clips are Tabard's (avatar-3d/tabard: idle, walk, talk and the extras — sitEat, sitRead, eat, read, sleep, pray,
// stretch, drink, laugh, nod, crossArms, lookAround, wave, cheer, dance, point, profHammer, profChop, profStir,
// profStitch, profGather, forage, hoeChop, water, carryBox, carrySack); schedulekit/tests checks every one exists. A game
// without a clip maps it (Oathwild: its own short list) — `clipMap` in createTownLife's caller.
//
// Times in a role's day: 'HH:MM', 'start±H:MM' / 'end±H:MM' (the work shift), min(…) / max(…) of those. A time before
// dayStart (03:30) belongs to the night before (01:00 = 25:00). Blocks inside a shift are dropped (work wins). A third
// item { ontime: true } makes the walk there leave in time, giving up earlier stops if need be (as for a shift).
// where: 'home', 'work', 'type:<anchor type>', 'open:<lot role>' (a lot open now and for `stay` minutes),
//        'lot:<lot role>' (the same), 'kind:<house kind>' (a chapel…), 'anchor:<id>'; [spec, weight] to weigh a choice.
export default {
  version: 1,
  firstDay: 'mon',
  seasonDays: 28,
  dayStart: '03:30',
  rate: 0.5,               // game minutes per real second when a game does not say (a 48-minute day: a 100 m walk takes ~40 game minutes)
  walk: [1.15, 1.45],      // walking pace, m/s (each person their own)
  bodyR: 0.32,
  jitter: 12,              // minutes a fixed time moves day to day
  clipMinutes: 6,          // a standing person changes clip every few game minutes

  activities: {
    sleep:     { label: 'Asleep', where: ['home'], inside: true, clips: ['sleep'] },
    morning:   { label: 'Getting up', where: ['home'], inside: true, clips: ['stretch', 'idle'] },
    home:      { label: 'At home', where: ['home'], inside: true, clips: ['idle'] },
    eat:       { label: 'Eating', where: [['lot:inn', 1], ['home', 2]], inside: true, stay: 45, clips: ['sitEat'] },
    supper:    { label: 'Supper', where: [['lot:inn', 1], ['home', 1.5]], inside: true, stay: 60, clips: ['sitEat', 'drink', 'laugh'] },
    shop:      { label: 'Shopping', where: ['open:shop'], inside: true, stay: 30, visits: 2, minutes: 50, clips: ['idle', 'point'], fallback: 'stroll' },
    errand:    { label: 'On an errand', where: [['open:service', 1], ['open:civic', 1], ['type:notice', 1], ['type:mail', 1], ['open:shop', 2]], inside: 'door', stay: 20, visits: 2, minutes: 45, clips: ['idle', 'read'], fallback: 'stroll' },
    market:    { label: 'At the market', where: ['type:stall'], ring: [1.3, 2.2], stay: 30, visits: 2, minutes: 40, clips: ['lookAround', 'point', 'talk'], fallback: 'shop' },
    socialise: { label: 'Chatting', where: [['type:chat', 2], ['type:water', 1], ['type:sit', 1]], ring: [0.9, 1.6], clips: ['talk', 'laugh', 'nod', 'crossArms'] },
    read:      { label: 'Reading', where: ['type:sit'], ring: [0.6, 1.0], clips: ['sitRead'], fallback: 'socialise' },
    stroll:    { label: 'Out for a walk', where: [['type:chat', 1], ['type:water', 1], ['type:sit', 1], ['type:notice', 1], ['type:stall', 1]], ring: [1.0, 2.5], visits: 3, minutes: 25, clips: ['lookAround', 'idle'] },
    pray:      { label: 'At worship', where: ['kind:chapel'], inside: true, stay: 40, clips: ['pray'], fallback: 'socialise' },
    play:      { label: 'Playing', where: [['type:water', 1], ['type:chat', 1], ['type:sit', 1]], ring: [1.2, 3.0], clips: ['dance', 'cheer', 'wave', 'laugh'] },
    tend:      { label: 'Tending', where: [['type:animals', 2], ['type:field', 1], ['type:work', 1]], clips: ['forage', 'profGather', 'water'], fallback: 'errand' },
  },

  // a lot's staff: the first job whose match fits (words in the lot's id / label / house kind, its role, its kind)
  jobs: [
    { id: 'smith', label: 'Smith', match: { words: ['forge', 'smith', 'anvil'] }, anchors: ['work', 'door'], clips: ['profHammer', 'idle', 'profHammer', 'crossArms'] },
    { id: 'mechanic', label: 'Mechanic', match: { words: ['garage', 'mechanic'] }, anchors: ['work', 'door'], clips: ['profHammer', 'crossArms', 'idle'] },
    { id: 'groom', label: 'Groom', match: { words: ['stable'] }, anchors: ['stable', 'animals', 'work', 'door'], clips: ['forage', 'profGather', 'idle'] },
    { id: 'carpenter', label: 'Carpenter', match: { words: ['carpenter', 'lumber', 'saw', 'joiner'] }, anchors: ['work', 'door'], clips: ['profChop', 'profHammer', 'idle'] },
    { id: 'innkeeper', label: 'Innkeeper', match: { roles: ['inn'], words: ['inn', 'saloon', 'tavern'] }, anchors: ['work', 'door'], inside: 'door', clips: ['talk', 'drink', 'laugh', 'idle'] },
    { id: 'healer', label: 'Healer', match: { roles: ['service'], words: ['clinic', 'healer'] }, anchors: ['door'], inside: 'door', clips: ['talk', 'nod'] },
    { id: 'watch', label: 'Watch', match: { words: ['tower', 'watch', 'gate'] }, anchors: ['watch', 'work', 'door'], clips: ['lookAround', 'crossArms', 'idle'] },
    { id: 'priest', label: 'Priest', match: { kinds: ['chapel'], words: ['chapel', 'shrine', 'temple'] }, anchors: ['door'], inside: 'door', clips: ['pray', 'read'] },
    { id: 'clerk', label: 'Clerk', match: { roles: ['civic'] }, anchors: ['door'], inside: 'door', clips: ['read', 'idle'] },
    { id: 'farmer', label: 'Farmer', match: { roles: ['farm'] }, anchors: ['field', 'animals', 'work'], clips: ['hoeChop', 'water', 'forage'] },
    { id: 'shopkeeper', label: 'Shopkeeper', match: { roles: ['shop', 'trade'] }, anchors: ['work', 'stall', 'door'], inside: 'door', clips: ['idle', 'talk', 'nod', 'crossArms'] },
    { id: 'trader', label: 'Trader', match: {}, clips: ['talk', 'point', 'idle', 'wave'] },
    { id: 'guard', label: 'Guard', match: {}, clips: ['walk'] },
  ],
  // the clip a work spot asks for, by a word in its name (before the job's own clips)
  workClips: {
    anvil: ['profHammer', 'profHammer', 'idle'], forge: ['profHammer', 'idle'], 'repair': ['profHammer', 'crossArms'],
    saw: ['profChop', 'idle'], lumber: ['carryBox', 'idle'], chop: ['profChop', 'idle'], vat: ['profStir', 'idle'], kiln: ['profStir', 'idle'], oven: ['profStir', 'idle'],
    trough: ['forage', 'idle'], hay: ['profGather', 'idle'], 'hen': ['forage', 'idle'], garden: ['hoeChop', 'water', 'forage'], bed: ['hoeChop', 'water'], field: ['hoeChop', 'water'],
    dock: ['carrySack', 'carryBox', 'idle'], woodpile: ['profChop', 'carryBox'], porch: ['idle', 'talk', 'nod', 'crossArms'], pump: ['idle', 'crossArms'],
  },

  roles: {
    worker: {
      label: 'Worker',
      off: 'villager',             // a day the work place is shut
      days: {
        default: [
          ['min(06:30,start-1:00)', 'morning'], ['08:00', 'errand'], ['10:00', 'socialise'], ['12:00', 'eat'], ['14:00', 'shop'], ['16:00', 'stroll'],
          ['start', 'work'], ['end', 'home'], ['max(end+0:30,18:30)', 'supper'], ['max(end+1:45,20:00)', 'socialise'], ['max(end+2:30,21:45)', 'home'], ['max(end+3:00,22:30)', 'sleep'],
        ],
      },
      // a shift that ends late at night or the morning after
      night: [
        ['end', 'home'], ['end+0:20', 'sleep'], ['13:00', 'morning'], ['14:00', 'eat'], ['15:30', 'errand'], ['17:00', 'socialise'], ['start-1:30', 'supper'], ['start', 'work'],
      ],
    },
    villager: {
      label: 'Villager',
      days: {
        default: [['06:45', 'morning'], ['08:00', 'errand'], ['09:30', 'market'], ['11:00', 'socialise'], ['12:15', 'eat'], ['13:30', 'home'], ['15:00', 'shop'], ['16:30', 'stroll'], ['18:30', 'supper'], ['20:00', 'socialise'], ['21:30', 'home'], ['22:15', 'sleep']],
        sat: [['07:30', 'morning'], ['09:00', 'market'], ['11:00', 'shop'], ['12:30', 'eat'], ['14:00', 'stroll'], ['16:00', 'socialise'], ['18:30', 'supper'], ['20:30', 'socialise'], ['23:00', 'sleep']],
        sun: [['07:30', 'morning'], ['09:00', 'pray'], ['10:30', 'socialise'], ['12:30', 'eat'], ['14:00', 'stroll'], ['16:00', 'read'], ['18:00', 'supper'], ['20:00', 'home'], ['21:45', 'sleep']],
      },
    },
    labourer: {
      label: 'Labourer',
      days: {
        default: [['05:45', 'morning'], ['06:30', 'tend'], ['10:00', 'errand'], ['11:30', 'eat'], ['12:30', 'tend'], ['16:00', 'shop'], ['17:30', 'socialise'], ['18:30', 'supper'], ['20:30', 'socialise'], ['21:30', 'sleep']],
        sun: [['07:30', 'morning'], ['09:00', 'pray'], ['10:30', 'stroll'], ['12:30', 'eat'], ['14:00', 'socialise'], ['17:00', 'home'], ['18:30', 'supper'], ['21:00', 'sleep']],
      },
    },
    elder: {
      label: 'Elder',
      days: {
        default: [['07:30', 'morning'], ['09:00', 'read'], ['10:30', 'market'], ['12:00', 'eat'], ['13:00', 'home'], ['15:00', 'socialise'], ['17:00', 'read'], ['18:00', 'supper'], ['19:30', 'home'], ['21:00', 'sleep']],
        sun: [['07:30', 'morning'], ['08:45', 'pray'], ['11:00', 'socialise'], ['12:30', 'eat'], ['14:00', 'home'], ['16:00', 'read'], ['18:00', 'supper'], ['20:30', 'sleep']],
      },
    },
    child: {
      label: 'Child',
      days: {
        default: [['07:00', 'morning'], ['08:30', 'play'], ['10:00', 'errand'], ['11:00', 'play'], ['12:15', 'eat'], ['13:00', 'home'], ['15:00', 'play'], ['17:30', 'home'], ['18:00', 'supper'], ['19:00', 'play'], ['20:00', 'home'], ['20:30', 'sleep']],
        sun: [['07:30', 'morning'], ['09:00', 'pray'], ['10:30', 'play'], ['12:30', 'eat'], ['14:00', 'play'], ['17:00', 'home'], ['18:00', 'supper'], ['19:30', 'sleep']],
      },
    },
  },
  // opening hours for a lot that has none (the market town's street shops): by lot role
  defaultHours: {
    shop: { open: 8, close: 18, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] }, trade: { open: 7, close: 17, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
    inn: { open: 11, close: 24 }, service: { open: 9, close: 17, days: ['mon', 'tue', 'wed', 'thu', 'fri'] }, civic: { open: 9, close: 17, days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  },
  residents: [['villager', 5], ['labourer', 3], ['elder', 2], ['child', 2]],

  // weather: outdoor leisure moves indoors (work goes on)
  weather: {
    clear: {}, cloudy: {}, fog: { swap: { read: 'socialise' } },
    rain: { swap: { socialise: 'eat', stroll: 'home', read: 'home', play: 'home', market: 'shop', tend: 'tend' } },
    storm: { swap: { socialise: 'home', stroll: 'home', read: 'home', play: 'home', market: 'home', shop: 'home', errand: 'home', tend: 'home' } },
    snow: { swap: { read: 'home', stroll: 'socialise', market: 'shop' } },
  },
  // seasons move mornings (before 10:00) and evenings (after 17:00), and swap a few things
  seasons: {
    spring: {},
    summer: { morning: -15, evening: 45 },
    autumn: { evening: -15 },
    winter: { morning: 30, evening: -45, swap: { read: 'home', stroll: 'socialise', play: 'home' } },
  },
  // a few people keep their own hours
  traits: {
    early: { label: 'Early riser', chance: 0.14, morning: -45, evening: -45 },
    late: { label: 'Night owl', chance: 0.14, morning: 45, evening: 60 },
  },
};
