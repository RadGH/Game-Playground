// Cairnhollow — "let me inspect everything": one designed card for whatever was tapped — a citizen, a visitor, a
// sellsword, a raider, a room, a tile of rock or floor, water, lava, fire, a piece of furniture, a tree.
// A side panel on wide screens, a sheet above the bar on phones. People and rooms refresh while open.
import * as THREE from 'three';
import { fmt } from '../../../../shared/format.js';
import { MAT, NEED_NAMES, NEEDS, STAT_NAMES, STATS, SKILL_NAMES, SKILLS, F, FL, FMAX, S as ST, GROUND, KIND, TILE, LEVEL, W, D, xOf, yOf, zOf, levelName } from '../sim/consts.js';
import { icon } from './icons.js';
import { moodColour, moodWord } from './hud.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND_NAME = { citizen: 'Citizen', visitor: 'Traveller', merc: 'Sellsword', raider: 'Raider', lurker: 'Lurker', beast: 'Wolf' };
const RACE = { dwarf: 'Dwarf', elf: 'Elf', human: 'Human' };
const TRAIT = { abrasive: 'Blunt', kind: 'Kind', shy: 'Shy', pompous: 'Grand airs', pious: 'Devout', cynical: 'Gloomy', jolly: 'Cheerful', nervous: 'Nervous', greedy: 'Greedy', brave: 'Brave', coward: 'Timid', gruff: 'Gruff', romantic: 'Romantic', scholar: 'Curious mind', drunkard: 'Loves a drink', grieving: 'Grieving', paranoid: 'Suspicious', archaic: 'Old-fashioned', honorable: 'Honest', loyal: 'Loyal', sarcastic: 'Dry wit', hungry: 'Always hungry', third_person: 'Odd speaker', bloodlust: 'Fierce', cruel: 'Harsh' };
const STAT_TIP = { charm: 'How easily they make friends and how talks go', temper: 'How quickly they quarrel (and come to blows)', courage: 'Whether they stand and fight or run, and how gladly they join the squad', greed: 'How much they want to be paid, and whether they leave when they are not', kindness: 'How well they take what others say', faith: 'How much they need a shrine', curiosity: 'What they talk about, and how quickly they learn' };

export function createInspect(app) {
  const M = app.mirror;
  const el = document.createElement('section'); el.className = 'ch-inspect'; el.hidden = true; el.setAttribute('aria-label', 'Details');
  document.getElementById('ui').append(el);
  let cur = null, timer = 0, detail = null, busy = false;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, id = +b.dataset.id || cur?.id;
    app.audio.play('ui.click');
    if (a === 'close') return api.close();
    if (a === 'person') return api.open({ kind: 'person', id });
    if (a === 'room') return api.open({ kind: 'room', id });
    if (a === 'art') { app.gw.artefact(id); return; }
    if (a === 'fly') { const p = M.byId.get(id); if (p) { app.follow = id; app.flyTo(p.cell); } return; }
    if (a === 'enlist') { const r = await app.host.command({ type: 'enlist', id }); if (r.ok) app.toast(r.off ? 'Back to their old work' : 'Joined the squad'); }
    if (a === 'hire') { const r = await app.host.command({ type: 'hire', id }); if (!r.ok) app.toast(r.why || 'Could not hire them', r.more ? 'info' : 'bad'); else app.toast('Hired as a sellsword', 'good'); }
    if (a === 'dismiss') await app.host.command({ type: 'dismiss', id });
    if (a === 'furnish') { const r = await app.host.command({ type: 'furnish', room: id }); app.toast(r.ok ? `${r.n} pieces planned` : r.why || 'Nothing to add'); }
    if (a === 'unroom') { await app.host.command({ type: 'unroom', room: id }); return api.close(); }
    if (a === 'dig') { const r = await app.host.command({ type: 'dig', cells: [cur.cell] }); if (!r.ok) app.toast(r.why, 'bad'); }
    if (a === 'cut') await app.host.command({ type: 'cut', cells: [cur.cell] });
    if (a === 'remove') await app.host.command({ type: 'remove', cells: [cur.cell] });
    if (a === 'cancel') await app.host.command({ type: 'cancel', cells: [cur.cell] });
    if (a === 'gates') await app.host.command({ type: 'gates', shut: !M.gateShut });
    if (a === 'vault') { const r = await app.host.command({ type: 'vault' }); if (!r.ok) app.toast(r.why, 'bad'); return; }
    if (a === 'floodgates') await app.host.command({ type: 'floodgates', shut: !M.floodShut });
    if (a === 'raise') { const r = await app.host.command({ type: 'raise', room: id }); app.toast(r.ok ? `Walls and a roof planned (${r.n} pieces)` : r.why); }
    if (a === 'pin') { await app.host.command({ type: 'pin', id, skill: b.dataset.skill || null }); }
    setTimeout(() => render(true), 120);
  });

  /** The person nearest a tap on screen (within 34 px of their middle). */
  function personAt(sx, sy) {
    const cam = app.view.camera, r = app.view.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    let best = null, bd = 34;
    for (const p of M.people) {
      if (p.gone && !p.dead || p.held || yOf(p.cell) > app.level) continue;
      const pos = app.people.posOf(p.id); if (!pos) continue;
      v.set(pos[0], pos[1] + 0.9, pos[2]).project(cam);
      if (v.z > 1) continue;
      const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height, d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  const head = (title, sub, por = '') => `<header class="ch-card-head">${por}<div><h2>${esc(title)}</h2><div class="sub">${sub}</div></div><button class="ch-btn ch-icon ch-small x" data-act="close" aria-label="Close">${icon('x', 18)}</button></header>`;
  const row = (k, v) => `<div class="ch-row"><span>${esc(k)}</span><span>${v}</span></div>`;
  const sec = (t, body) => `<div class="ch-sec"><h4>${esc(t)}</h4>${body}</div>`;
  const signed = v => `<b class="${v > 0 ? 'good' : v < 0 ? 'bad' : ''}">${v > 0 ? '+' : ''}${fmt(v)}</b>`;

  function personCard(p) {
    const lite = M.byId.get(p.id) || {};
    const por = `<div class="por" data-portrait="${p.id}">${app.portraits.img(p.id) || icon('user', 34)}</div>`;
    const kind = KIND_NAME[p.kind] + (p.adventurer ? ', adventurer' : '') + (p.noble ? ', noble' : '') + (p.squad && p.kind === KIND.CITIZEN ? ', soldier' : '');
    const sub = `${RACE[p.race]} · ${p.child ? (p.sex === 'female' ? 'girl' : 'boy') : p.sex === 'female' ? 'woman' : 'man'} · ${esc(p.ageText || `${fmt(p.age)} years`)} · ${esc(kind)}`;
    let h = head(p.name, sub, por) + '<div class="ch-card-body">';
    h += `<div class="ch-row"><span>${icon('footprints', 16)} Now</span><span><b>${esc(p.task)}</b></span></div>`;
    h += `<div class="ch-row"><span>Mood</span><span style="color:${moodColour(p.mood)}"><b>${fmt(p.mood)}</b> ${moodWord(p.mood)}</span></div><div class="ch-mood"><i style="width:${p.mood}%;background:${moodColour(p.mood)}"></i></div>`;
    h += row('Health', `${fmt(Math.round(p.hp))} / ${fmt(p.maxHp)}${lite.down ? ' <span class="bad">(down)</span>' : ''}`);
    if (p.kind === KIND.VISITOR) h += row('Coins in purse', fmt(p.coins)) + row('From', esc(p.origin || 'the road')) + (p.rentRoom ? row('Room', 'Renting an inn room') : '');
    if (p.child && p.family?.learns) h += row('Learning', `${SKILL_NAMES[p.family.learns] || p.family.learns} (${fmt(Math.floor(p.skills[p.family.learns] || 0))}), from watching a parent`);
    if (p.elder) h += row('Elder', 'Works a little slower; their stories cheer the young');
    if (p.heirloomArt) h += `<button class="ch-list-row" data-act="art" data-id="${p.heirloomArt.id}"><span class="face">${icon({ weapon: 'sword', armour: 'shield', tool: 'hammer', instrument: 'music' }[p.heirloomArt.type] || 'gem', 20)}</span><span class="who"><b>Carries ${esc(p.heirloomArt.name)}</b><span>${esc(p.heirloomArt.qualityWord)} ${esc(p.heirloomArt.material)} ${esc(p.heirloomArt.kind)} · ${esc(p.heirloomArt.bonus)}</span></span></button>`;
    if (p.armed) h += row('Gear', 'Forged weapons and armour (+2 to hit, +2 damage, 2 less taken, +10 health)');
    if (p.kind === KIND.MERC) h += row('Wage', `${fmt(app.T.mercWage)} coins a season`) + row('Loyalty', `${fmt(p.loyalty ?? 3)} of 3`);
    if (p.asks?.length) h += sec(`Asks for (${p.asks.filter(a => a.met).length} of ${p.asks.length} met)`, p.asks.map(a => `<div class="ch-th"><span>${icon(a.met ? 'check' : 'circle', 15)} ${esc(a.text)}</span>${a.met ? '<b class="good">Met</b>' : '<b class="dim">Not yet</b>'}</div>`).join('') + '<div class="dim" style="margin-top:4px">Meet every ask before they leave for their gift.</div>');
    // wants first: what they ask for (the owner's "requirements")
    if (p.wants?.length) h += sec('Wants', p.wants.map(w => `<div class="ch-th"><span>${icon('circle-alert', 15)} ${esc(w.text)}</span></div>`).join(''));
    h += sec('Why they feel this way', (p.moodParts || []).slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([t, v]) => `<div class="ch-th"><span>${esc(t)}</span>${signed(v)}</div>`).join('') || '<div class="dim">Nothing much</div>');
    h += sec('Needs', `<div class="ch-needs">${NEEDS.filter(n => (p.kind === KIND.CITIZEN || (n !== 'room' && n !== 'faith')) && !(p.child && (n === 'room' || n === 'faith' || n === 'drink'))).map(n => { const v = Math.round(p.needs[n]); return `<div class="ch-need">${NEED_NAMES[n]} <b>${fmt(v)}</b><div class="b"><i style="width:${v}%;background:${moodColour(v)}"></i></div></div>`; }).join('')}</div>`);
    if (p.kind !== KIND.RAIDER) {
      h += sec('Nature', (p.traits || []).map(t => `<span class="ch-tag">${esc(TRAIT[t] || t)}</span>`).join('') + `<div class="ch-stats" style="margin-top:6px">${STATS.map(s => `<div class="ch-stat" data-tip="${esc(STAT_TIP[s])}"><b>${fmt(p.stats[s])}</b>${STAT_NAMES[s]}</div>`).join('')}</div>`);
      h += sec('Likes', `${row('Food', esc(p.likes.food))}${row('Drink', esc(p.likes.drink))}${row('Stone or metal', esc(p.likes.material))}${row('Pastime', esc(p.likes.pastime))}${row('Dislikes', esc(p.dislike))}`);
      const sk = SKILLS.map(s => [s, p.skills[s]]).sort((a, b) => b[1] - a[1]).slice(0, 6);
      h += sec('Best at', `<div class="ch-grid2">${sk.map(([s, v]) => `<div class="ch-row"><span>${SKILL_NAMES[s]}</span><b>${fmt(Math.floor(v))}</b></div>`).join('')}</div>`);
      if (p.kind === KIND.CITIZEN && !p.child) {
        const pins = [['', 'Whatever suits them'], ['mining', 'Mining first'], ['building', 'Building first'], ['farming', 'Farming first'], ['brewing', 'Brewing first'], ['cooking', 'Cooking first'], ['crafting', 'Crafting first'], ['music', 'Music first'], ['serving', 'Serving first'], ['woodcutting', 'Felling first']];
        h += sec('Work', `<div class="ch-actions" style="margin-top:0">${pins.map(([k, t]) => `<button class="ch-btn ch-small${(p.pin || '') === k ? ' ch-primary' : ''}" data-act="pin" data-id="${p.id}" data-skill="${k}">${t}</button>`).join('')}</div>`);
      }
      const F = p.family; if (F && (F.parents.length || F.kids.length || F.widowed)) {
        const fr = (q, rel) => q.id ? `<button class="ch-list-row" data-act="person" data-id="${q.id}"><span class="who"><b>${esc(q.name)}</b><span>${rel}${q.child ? ` · ${fmt(q.age)}, a child` : q.age ? ` · ${fmt(q.age)}` : ''}</span></span></button>` : `<div class="ch-row"><span>${esc(q.name)}</span><span class="dim">${rel}, remembered</span></div>`;
        h += sec('Family', F.parents.map(q => fr(q, 'Parent')).join('') + (F.widowed ? fr(F.widowed, 'Late partner') : '') + F.kids.map(q => fr(q, 'Child')).join(''));
      }
      if (p.rels?.length) h += sec('People they know', p.rels.map(r => `<button class="ch-list-row" data-act="person" data-id="${r.id}"><span class="who"><b>${esc(r.name)}</b><span>${r.married ? 'Married' : r.partner ? 'In love' : relWord(r.warmth)}</span></span>${signed(r.warmth)}</button>`).join(''));
      if (p.talks?.length) h += sec('Lately they said', p.talks.map(t => `<div class="ch-talk">${t.lines.map(l => `<p><b>${esc(nameOf(l.who))}:</b> ${esc(l.text)}</p>`).join('')}</div>`).join(''));
    }
    h += '<div class="ch-actions">';
    h += `<button class="ch-btn ch-small" data-act="fly" data-id="${p.id}">${icon('locate-fixed', 16)}Follow</button>`;
    if (p.kind === KIND.CITIZEN && !p.child) h += `<button class="ch-btn ch-small${p.squad ? '' : ' ch-primary'}" data-act="enlist" data-id="${p.id}">${icon('shield', 16)}${p.squad ? 'Leave the squad' : 'Enlist'}</button>`;
    if (p.kind === KIND.VISITOR && p.adventurer) h += `<button class="ch-btn ch-small ch-primary" data-act="hire" data-id="${p.id}">${icon('hand-coins', 16)}Hire (${fmt(app.T.mercWage + (p.asked ? 15 : 0))} coins)</button>`;
    if (p.kind === KIND.MERC) h += `<button class="ch-btn ch-small" data-act="dismiss" data-id="${p.id}">Let them go</button>`;
    if (p.bedRoom) h += `<button class="ch-btn ch-small" data-act="room" data-id="${p.bedRoom.id}">${icon('bed', 16)}Their room</button>`;
    return h + '</div></div>';
  }
  const relWord = w => w >= 60 ? 'Close friend' : w >= 25 ? 'Friend' : w >= 8 ? 'Friendly' : w > -8 ? 'Knows them' : w > -30 ? 'Dislikes' : 'Rival';
  const nameOf = id => M.byId.get(id)?.short || 'Someone';

  function foeCard(p) {
    const names = { goblin_warrior: 'Goblin raider', goblin_guard: 'Goblin shieldbearer', goblin_shaman: 'Goblin firecaller', lizardfolk: 'Deep lurker', wolf: 'Grey wolf', ram: 'Battering ram', catapult: 'Siege catapult', skeleton_warrior: 'Restless guard', skeleton_archer: 'Restless guard', ogre: 'The Deep Warden' };
    let h = head(names[p.model] || p.name, p.kind === 'engine' ? (p.model === 'ram' ? 'Rolls to a gate or wall and beats it down' : 'Throws stones at walls, roofs and people from afar') : p.kind === 'lurker' ? 'Climbed out of the caverns' : p.kind === 'beast' ? 'Came out of the woods, hungry' : 'Came down the road for the stores', `<div class="por">${icon('skull', 34)}</div>`) + '<div class="ch-card-body">';
    h += row('Health', `${fmt(Math.round(p.hp))} / ${fmt(p.maxHp)}`) + row('Doing', p.down || p.dead ? 'Beaten' : p.task === 'fight' ? 'Fighting' : p.task === 'leave' ? 'Running away' : 'Looking for the stores');
    h += sec('How to beat them', p.kind === 'engine' ? '<div class="dim">Soldiers can hack it apart, and a manned ballista (Build → Furniture) shoots bolts that hit it hard. Beat the warband and it leaves its engines behind.</div>' : '<div class="dim">Enlist people or hire an adventurer (Defend), station the squad near the way in and shut the gate. Raiders run when half of them are down.</div>');
    return h + `<div class="ch-actions"><button class="ch-btn ch-small" data-act="fly" data-id="${p.id}">${icon('locate-fixed', 16)}Follow</button></div></div>`;
  }
  function roomCard(r) {
    const K = app.data.rooms.kinds[r.kind];
    let h = head(K.name, `${r.cells.length} tiles · ${levelName(r.level)} · <b style="color:${K.colour}">${esc(r.tier || '')}</b>`, `<div class="por" style="border-color:${K.colour}">${icon(K.icon, 34)}</div>`) + '<div class="ch-card-body">';
    h += `<div class="dim" style="margin-bottom:6px">${esc(K.blurb)}</div>`;
    h += row('Working', r.works ? '<b class="good">Yes</b>' : '<b class="bad">Not yet</b>');
    if (r.lacks?.length) h += sec('Still needs', r.lacks.map(l => `<div class="ch-th"><span>${icon('circle-alert', 15)} ${esc(l.name)}</span><b>${fmt(l.have)} / ${fmt(l.want)}</b></div>`).join(''));
    if (detail?.q) h += sec(`Quality ${fmt(detail.q.score)} — ${esc(detail.q.tier)}`, detail.q.parts.map(([t, v]) => `<div class="ch-th"><span>${esc(t)}</span>${signed(v)}</div>`).join(''));
    const items = (M.items || []).filter(it => it.room === r.id);
    const count = {}; for (const it of items) { const k = app.data.furniture.items[it.kind]?.name || it.kind; count[k] = count[k] || { built: 0, plan: 0 }; count[k][it.built ? 'built' : 'plan']++; }
    h += sec('Furniture', Object.entries(count).map(([k, c]) => row(k, `${fmt(c.built)}${c.plan ? ` <span class="dim">(+${fmt(c.plan)} to build)</span>` : ''}`)).join('') || '<div class="dim">None yet</div>');
    if (detail) {
      const ppl = [...(detail.sleepers || []).map(x => [x, 'Sleeps here']), ...(detail.workers || []).map(x => [x, x.task]), ...(detail.guests || []).map(x => [x, 'Rents this room'])];
      if (ppl.length) h += sec('People', ppl.map(([x, t]) => `<button class="ch-list-row" data-act="person" data-id="${x.id}"><span class="who"><b>${esc(x.name)}</b><span>${esc(t)}</span></span></button>`).join(''));
    }
    if (r.shored) h += row('Shored up', 'Timber props hold the ceiling');
    const open = r.cells.some(c => yOf(c) > M.g.top[zOf(c) * W + xOf(c)]);
    if (open) h += sec('Open to the sky', `<div class="dim">Rain falls in and people sleep badly under the sky. Raise walls and a roof (${M.race === 'dwarf' ? 'stone' : M.race === 'elf' ? 'grown living wood' : 'timber'}).</div>`);
    h += `<div class="ch-actions">${open ? `<button class="ch-btn ch-small ch-primary" data-act="raise" data-id="${r.id}">${icon('house', 16)}Raise walls and roof</button>` : ''}<button class="ch-btn ch-small ${open ? '' : 'ch-primary'}" data-act="furnish" data-id="${r.id}">${icon('hammer', 16)}Furnish</button><button class="ch-btn ch-small ch-danger" data-act="unroom" data-id="${r.id}">${icon('eraser', 16)}Remove room</button></div>`;
    if (cur.cell >= 0) h += tileBits(cur.cell, true);
    return h + '</div>';
  }
  function tileBits(c, small = false) {
    const g = M.g, m = g.mat[c], y = yOf(c);
    let h = '';
    const rows = [];
    if (!small) rows.push(['Level', `${levelName(y)}${y < GROUND ? ' (under the ground)' : ''}`]);
    if (m) rows.push(['Rock', MAT[m].name], ['What digging gives', ({ stone: 'Stone (sometimes)', ore: 'Ore', gold: 'Gold!', gems: 'A gem' })[MAT[m].gives] || 'Nothing to keep']);
    else {
      const below = c - W * D >= 0 ? g.mat[c - W * D] : 0;
      rows.push(['Floor', g.flags[c] & FL.STAIRS ? 'Stairs' : below ? (g.flags[c] & FL.GRASS ? 'Grass' : g.flags[c] & FL.ROAD ? 'The road' : g.flags[c] & FL.ASH ? 'Ash' : MAT[below].name) : 'Open drop']);
      if (g.fluid[c]) rows.push([g.fkind[c] === F.LAVA ? 'Lava' : 'Water', `${fmt(g.fluid[c])} of ${FMAX} deep${g.fkind[c] === F.WATER ? (g.fluid[c] >= 4 ? ' — too deep to walk' : ' — slows walkers') : ' — burns anything it touches'}`]);
      if (g.fire[c]) rows.push(['Fire', 'Burning — it will die out soon, or water puts it out']);
      if (g.struct[c] === ST.VAULT) rows.push(['Vault door', M.vaultOpen ? 'Broken open' : 'Sealed since the old kings: something waits behind it']);
      else if (g.struct[c]) rows.push([g.struct[c] === ST.GATE ? 'Gate' : g.struct[c] === ST.FLOODGATE ? 'Floodgate' : 'Door', g.struct[c] === ST.GATE ? (M.gateShut ? 'Shut' : 'Open') : g.struct[c] === ST.FLOODGATE ? (M.floodShut ? 'Shut: water and lava stop here' : 'Open') : 'People pass through']);
      if (y >= GROUND && y > g.top[zOf(c) * W + xOf(c)]) rows.push(['Sky', 'Open to the sky']);
    }
    const o = M.orderAt?.get(c); if (o) rows.push(['Planned', ({ dig: 'Dig out', stairs: 'Stairs down', cut: 'Fell', build: 'Build', wall: 'Wall', door: 'Door', gate: 'Gate', remove: 'Take apart' })[o.type] + (o.stuck ? ' — nobody can reach it' : o.wait ? ' — waiting for materials' : o.taker ? ' — someone is on it' : '')]);
    h += sec(small ? 'This tile' : 'Details', rows.map(([k, v]) => row(k, esc(v))).join(''));
    if (!small) {
      h += '<div class="ch-actions">';
      if (m && !o) h += `<button class="ch-btn ch-small ch-primary" data-act="dig">${icon('pickaxe', 16)}Dig it out</button>`;
      if (o) h += `<button class="ch-btn ch-small" data-act="cancel">${icon('x', 16)}Cancel the plan</button>`;
      if (g.struct[c] === ST.VAULT && !M.vaultOpen) h += `<button class="ch-btn ch-small ch-primary" data-act="vault">${icon('lock-open', 16)}Break the seal</button>`;
      if (g.struct[c] === ST.FLOODGATE) h += `<button class="ch-btn ch-small" data-act="floodgates">${icon(M.floodShut ? 'lock-open' : 'lock', 16)}${M.floodShut ? 'Open the floodgates' : 'Shut the floodgates'}</button>`;
      if (g.struct[c] === ST.GATE) h += `<button class="ch-btn ch-small" data-act="gates">${icon(M.gateShut ? 'lock-open' : 'lock', 16)}${M.gateShut ? 'Open the gates' : 'Shut the gates'}</button>`;
      if ((g.struct[c] && g.struct[c] !== ST.VAULT) || m === 11) h += `<button class="ch-btn ch-small ch-danger" data-act="remove">${icon('eraser', 16)}Take it down</button>`;
      h += '</div>';
    }
    return h;
  }
  function tileCard(c) {
    const g = M.g, m = g.mat[c];
    const title = m ? MAT[m].name : g.fire[c] ? 'Fire' : g.fluid[c] ? (g.fkind[c] === F.LAVA ? 'Lava' : 'Water') : g.struct[c] === ST.VAULT ? 'Vault door' : g.struct[c] === ST.FLOODGATE ? 'Floodgate' : g.struct[c] === ST.GATE ? 'Gate' : g.struct[c] === ST.DOOR ? 'Door' : 'Open floor';
    const ic = m ? (MAT[m].gives === 'gems' ? 'gem' : MAT[m].gives === 'gold' ? 'coins' : 'mountain') : g.fire[c] ? 'flame' : g.fluid[c] ? (g.fkind[c] === F.LAVA ? 'flame' : 'droplets') : 'square-dashed';
    return head(title, `${levelName(yOf(c))} · tile ${xOf(c) + 1}, ${zOf(c) + 1}`, `<div class="por">${icon(ic, 34)}</div>`) + '<div class="ch-card-body">' + tileBits(c) + '</div>';
  }
  function itemCard(c) {
    const it = M.itemAt.get(c); if (!it) return tileCard(c);
    const f = app.data.furniture.items[it.kind];
    const room = M.rooms.find(r => r.id === it.room);
    let h = head(f.name, `${it.built ? (f.monument ? 'Standing' : 'Built') : 'Planned — waiting for a builder'}${room ? ` · in the ${esc(app.data.rooms.kinds[room.kind].name.toLowerCase())}` : ''}`, `<div class="por">${icon(f.monument ? 'landmark' : 'sofa', 34)}</div>`) + '<div class="ch-card-body">';
    const mon = f.monument && (M.mons || []).find(x => x.item === it.id);
    if (mon) h += `<div class="ch-inscription"><span>${icon('landmark', 18)}</span><p>“${esc(mon.text)}”</p></div>` + row('Remembers', esc(mon.label)) + (mon.built ? row('Raised', `${['Spring', 'Summer', 'Autumn', 'Winter'][Math.floor(mon.day / 6) % 4]}, year ${Math.floor(mon.day / 24) + 1}`) : '') + row('Fame when it stands', `+${fmt(f.fame)}`);
    h += row('Adds to a room', `+${fmt(f.value)} quality`) + row('Made from', Object.entries(f.cost).map(([k, v]) => `${fmt(v)} ${k}`).join(', ')) + row('Burns', f.burns ? 'Yes' : 'No');
    if (f.light) h += row('Light', `Lights ${fmt(f.light)} tiles around`);
    const sleeper = it.kind === 'bed' ? M.people.find(p => p.kind === 'citizen' && p.sleeping && p.cell === c) : null;
    if (sleeper) h += row('Asleep here', esc(sleeper.short));
    h += `<div class="ch-actions">${room ? `<button class="ch-btn ch-small" data-act="room" data-id="${room.id}">${icon('layers', 16)}The room</button>` : ''}<button class="ch-btn ch-small ch-danger" data-act="remove">${icon('eraser', 16)}Take it away</button></div>`;
    return h + tileBits(c, true) + '</div>';
  }
  function treeCard(c) {
    const t = M.treeAt.get(c); if (!t) return tileCard(c);
    const name = { oak: 'Oak', birch: 'Birch', beech: 'Beech', spruce: 'Spruce', fir: 'Fir', pine: 'Pine' }[t.species] || 'Tree';
    let h = head(name, `${fmt(Math.round(t.h * Math.min(1, t.age ?? 1)))} m tall${(t.age ?? 1) < 1 ? ', still growing' : ''}`, `<div class="por">${icon('tree-pine', 34)}</div>`) + '<div class="ch-card-body">';
    h += row('Wood when felled', `${fmt(app.T.woodPerTree)}`) + row('Burns', 'Yes — keep fire and lava away');
    const o = M.orderAt?.get(c);
    h += `<div class="ch-actions">${o ? `<button class="ch-btn ch-small" data-act="cancel">${icon('x', 16)}Leave it standing</button>` : `<button class="ch-btn ch-small ch-primary" data-act="cut">${icon('axe', 16)}Fell it</button>`}</div>`;
    return h + '</div>';
  }

  async function render(force = false) {
    if (!cur || busy) return;
    busy = true;
    try {
      let html = '';
      if (cur.kind === 'person') { const p = await app.host.person(cur.id); if (!p) { api.close(); return; } html = personCard(p); app.portraits.want(p.id); }
      else if (cur.kind === 'foe') { const p = M.byId.get(cur.id); if (!p || p.gone && !p.dead) { api.close(); return; } const full = await app.host.person(cur.id); html = foeCard({ ...p, ...(full || {}) }); }
      else if (cur.kind === 'room') { const r = M.rooms.find(x => x.id === cur.id); if (!r) { api.close(); return; } const d = await app.host.room(cur.id); detail = d ? { ...d, q: { score: r.quality, tier: r.tier, parts: d.parts || [] } } : null; if (d) detail.q = await roomQ(r); html = roomCard(r); }
      else if (cur.kind === 'tile') html = tileCard(cur.cell);
      else if (cur.kind === 'item') html = itemCard(cur.cell);
      else if (cur.kind === 'tree') html = treeCard(cur.cell);
      if (!cur) return;
      const keep = el.scrollTop;
      if (html !== el._last || force) { el.innerHTML = html; el._last = html; el.scrollTop = keep; }
    } finally { busy = false; }
  }
  // the room's quality breakdown (the same rule the sim uses)
  async function roomQ(r) { const { roomQuality } = await import('../sim/rooms.js'); try { return roomQuality(fakeS(), M.rooms.find(x => x.id === r.id)); } catch { return { score: r.quality, tier: r.tier, parts: [] }; } }
  function fakeS() {
    const itemAt = new Map((M.items || []).map(it => [it.cell, it.id])), items = new Map((M.items || []).map(it => [it.id, it]));
    const lights = (M.items || []).filter(it => it.built && app.data.furniture.items[it.kind]?.light).map(it => ({ cell: it.cell, r: app.data.furniture.items[it.kind].light }));
    return { g: M.g, data: { rooms: app.data.rooms, furniture: app.data.furniture }, items, itemAt, lights, people: [] };
  }

  const api = {
    personAt,
    isOpen: () => !!cur,
    open(what) {
      cur = what; detail = null; el.hidden = false; document.body.classList.add('ch-inspecting'); el._last = ''; el.scrollTop = 0;
      app.sel = what.kind === 'person' || what.kind === 'foe' ? { kind: 'person', id: what.id } : { kind: 'cell', cell: what.cell };
      app.pieces.selectCell(what.kind === 'person' || what.kind === 'foe' ? null : what.kind === 'room' ? what.cell ?? -1 : what.cell);
      render(true); timer = 0;
    },
    close() { cur = null; el.hidden = true; document.body.classList.remove('ch-inspecting'); app.sel = null; app.follow = null; app.pieces.selectCell(null); },
    tick(dt) { if (!cur) return; timer += dt; if (timer > 1) { timer = 0; render(); } const pe = el.querySelector('[data-portrait]'); if (pe && !pe.querySelector('img')) { const im = app.portraits.img(+pe.dataset.portrait); if (im) pe.innerHTML = im; } },
    refresh: () => render(true),
  };
  return api;
}
export const _ = { TILE, LEVEL, D };
