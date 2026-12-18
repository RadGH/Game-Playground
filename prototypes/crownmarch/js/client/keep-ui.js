// Crownmarch — R8's screens for the Black Keep: the difficulty window (solo's New game choice, the host's New game, every
// player's vote in a world's first minute — each level in words with what it changes, in numbers), the Iron Regent's bar
// (his life with the phase marks, the phase in words, when his advisers come), the fight's moments (banners for a new
// phase, his advisers, the vote's result) and the shared end of the game (who did what, for every player).
//
//   const KU = createKeepUI({ app, units, rules, windows, toast, banner })
//   KU.difficulty({ current, mode: 'solo' | 'host' | 'vote', left }) → Promise<level | null (no vote) | undefined (closed)>
//   KU.levelText(i) → { name, line, nums: [[label, value]] }     KU.update()   KU.event(ev)
//   KU.summaryHtml(summary, kind)  (the end screens' "who did what")
import { fmt, short } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';

const clockText = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), r = s % 60; return m ? (r ? `${m} min ${r} s` : `${m} min`) : `${r} s`; };
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

export function createKeepUI({ app, units, rules, windows, toast, banner }) {
  const R = rules, LV = R.difficulty.levels, B = R.boss, PW = R.powers || {};
  const W = R.waves, players = () => Math.max(1, app.room?.seats?.length || 1);

  // ---------------------------------------------------------------- a difficulty level in words and numbers
  function levelText(i) {
    const d = LV[i], n0 = Math.floor(d.kd / 10), n3 = Math.floor(d.kd / 20), n6 = Math.floor(d.kd / 30), n = n0 + n3 + n6;
    const period = R.strength.base - R.strength.perTd * d.td, every = Math.max(10, W.every - W.everyPerPlayer * players());
    const band = n ? `${plural(n, 'soldier', 'soldiers')}${n3 + n6 ? ` (${fmt(n3 + n6)} stronger)` : ''} and a captain` : 'none';
    const up = Math.round((d.creepUp || 0) * R.difficulty.creepUp.life * 100);
    const LINES = [
      'No war bands from the Keep, no Black Obelisks or rebel camps. The creeps still grow stronger.',
      'Two small war bands after the grace period, a great army every 5 minutes.',
      'As the map is meant to be played: small war bands, the Strength grows a little faster.',
      'War bands of three, the Strength grows faster, foes 10 % tougher.',
      'War bands of three, the Strength grows every 7½ minutes, foes 15 % tougher.',
      'War bands of five, the Strength grows every 7 minutes, foes a quarter tougher.',
      'War bands of five, the Strength grows every 6½ minutes, foes a third tougher.',
      'War bands of seven, the Strength grows every 6 minutes, foes half again as tough.',
    ];
    return {
      name: d.name, line: LINES[i] || '',
      nums: [
        ['Each war band', band],
        ['Bands set out', n ? `every ${clockText(every)}${players() > 1 ? ` (${fmt(players())} players)` : ''}` : 'never'],
        ["The Regent's Strength grows", `every ${clockText(period)}`],
        ['Experience for a kill', `${fmt(d.xp)} %`],
        ['Foes\' life and damage', up ? `+${fmt(up)} %` : 'as written'],
      ],
    };
  }

  // ---------------------------------------------------------------- the difficulty window
  function difficulty({ current = 2, mode = 'solo', left = null } = {}) {
    let pick = Math.max(0, Math.min(7, current | 0));
    const head = mode === 'vote' ? 'Vote: the Keep’s army' : 'The Keep’s army';
    const sub = mode === 'vote' ? 'Every player votes once in the game\'s first minute; the result is the average, rounded down. Not voting is not counted.'
      : mode === 'host' ? 'Your vote: friends who join in the first minute vote too (the average, rounded down).'
      : 'Chosen once for this game. The Black Keep itself is the same at every level: the war bands, the Strength and the foes round the March change.';
    return new Promise(resolve => {
      let done = false;
      const finish = v => { if (done) return; done = true; resolve(v); w.close(); };
      const w = windows.open({ id: 'difficulty', title: head, size: 'wide', cls: 'cm-dk-win', render(body) {
        const timer = mode === 'vote' && left != null ? `<p class="cm-dk-left" role="status">The vote closes in <b>${fmt(Math.max(0, Math.round(left)))} s</b>.</p>` : '';
        body.innerHTML = `<p class="cm-dk-sub">${esc(sub)}</p>${timer}<div class="cm-dk-list" role="radiogroup" aria-label="Difficulty">${LV.map((_, i) => {
          const L = levelText(i);
          return `<button type="button" class="cm-dk-level${i === pick ? ' cm-on' : ''}" role="radio" aria-checked="${i === pick}" data-dk="${i}">
            <span class="cm-dk-head"><b>${esc(L.name)}</b><span class="cm-dk-step" aria-hidden="true">${'<i></i>'.repeat(i + 1)}</span></span>
            <span class="cm-dk-line">${esc(L.line)}</span>
            <span class="cm-dk-nums">${L.nums.map(([k, v]) => `<span><i>${esc(k)}</i><b>${esc(v)}</b></span>`).join('')}</span></button>`;
        }).join('')}</div>`;
        body.onclick = e => { const b = e.target.closest('[data-dk]'); if (!b) return; pick = +b.dataset.dk; w.render(); w.el.querySelector('[data-dk-go] span').textContent = goText(); };
        setTimeout(() => body.querySelector('.cm-dk-level.cm-on')?.scrollIntoView?.({ block: 'nearest' }), 30);
      }, foot: `${mode === 'vote' ? '<button type="button" class="cm-btn" data-dk-none>No vote</button>' : ''}<button type="button" class="cm-btn cm-primary" data-dk-go><span>${esc(goTextOf(pick))}</span></button>`, onClose: () => { if (!done) { done = true; resolve(undefined); } } });
      function goText() { return goTextOf(pick); }
      function goTextOf(i) { return mode === 'vote' ? `Vote ${LV[i].name}` : `Choose ${LV[i].name}`; }
      w.el.addEventListener('click', e => {
        if (e.target.closest('[data-dk-go]')) finish(pick);
        else if (e.target.closest('[data-dk-none]')) finish(null);
      });
    });
  }

  // ---------------------------------------------------------------- the Iron Regent's bar
  let barEl = null, hudEl = null, lastHtml = '', at = 0;
  function update() {
    // (five times a second is plenty for a bar; the frame loop calls this every frame)
    const now = performance.now(); if (now - at < 200) return; at = now;
    const f = app.empire?.foes, K = f?.keep;
    hudEl ||= document.querySelector('#hud');
    if (!barEl) { barEl = document.createElement('div'); barEl.className = 'cm-boss'; barEl.hidden = true; barEl.setAttribute('role', 'status'); barEl.setAttribute('aria-label', 'The Iron Regent'); hudEl?.append(barEl); }
    const r = K?.boss != null ? units.byId.get(K.boss) : null;
    // shown while he fights, or while he stands in the view near the camera
    // (not fighting: only when you look at him from close by — a wide view of the Keep keeps its sky clear)
    const near = r && !r.dead && app.cam.dist < 110 && Math.hypot(r.x - app.cam.x, r.z - app.cam.z) < 70;
    const show = app.mode === 'play' && r && !r.dead && (K.fight || near);
    if (hudEl && hudEl.classList.contains('cm-boss-on') !== !!show) hudEl.classList.toggle('cm-boss-on', !!show);
    if (!show) { if (!barEl.hidden) barEl.hidden = true; return; }
    const share = Math.max(0, Math.min(1, r.hp ?? 1)), max = K.maxHp || 400000, P = B.phases[K.phase || 0];
    const next = K.fight && K.nextSummon != null ? `High Advisers in ${fmt(K.nextSummon)} s` : 'Not fighting';
    const html = `<div class="cm-boss-top"><b>The Iron Regent</b><span class="cm-boss-phase">${K.fight ? esc(P.name) : 'Before his keep'}</span></div>
      <div class="cm-boss-life" aria-hidden="true"><i style="width:${(share * 100).toFixed(1)}%"></i>${B.phases.slice(1).map(p => `<em style="left:${p.from * 100}%"></em>`).join('')}</div>
      <div class="cm-boss-info"><span>${short(Math.round(share * max))} / ${short(max)} life</span><span>${esc(next)}${K.called ? ` · ${fmt(K.called)} called` : ''}</span></div>`;
    if (html !== lastHtml) { barEl.innerHTML = html; lastHtml = html; }
    barEl.hidden = false;
  }

  // ---------------------------------------------------------------- moments
  let voteAsked = false;
  function event(ev) {
    switch (ev.t) {
      case 'bossFight': if (ev.on) banner('The Iron Regent turns to fight', B.phases[ev.phase || 0].about, ev.at, 'war'); else if (ev.why === 'quiet') toast('The Iron Regent waits before his keep again: his advisers leave, his wounds close.', 'info', 5000); break;
      case 'bossPhase': banner(B.phases[ev.phase].name, B.phases[ev.phase].about, ev.at, 'war'); break;
      // (his advisers: the sim says it to every seat; the bar counts them)
      case 'voteOver': toast(`The Keep's army is set to ${ev.name}${ev.noVote ? ' (nobody voted)' : ` (${plural(ev.votes, 'vote', 'votes')})`}.`, 'info', 6000); if (windows.find('difficulty')) windows.find('difficulty').close(); break;
      case 'difficulty': if (!app.online || ev.t === 'difficulty') { /* the vote's toast says it at its end; a host's change later says it now */ } break;
      case 'cast': if (ev.blocked && ev.seat === app.seat) toast('Its Spell Shield blocked that spell: it is back in 40 s.', 'info', 3500); break;
      case 'fcast': if (ev.to != null && ev.to === app.heroId && !ev.blocked) {
        const P = PW[ev.k]; if (P && ['cripple', 'curse', 'slow', 'timestop', 'purge'].includes(ev.k)) toast(`${P.name} on your hero: ${P.about.replace(/^A foe /, 'he ').replace(/^Half of a foe's/, 'half of his').replace(/^Strips a foe's/, 'his').replace(/it /g, 'him ')}`, 'bad', 4000, 'pw-' + ev.k);
      } break;
    }
  }
  /** Online: a world joined while its vote is open — ask once (the window closes itself when the vote ends). */
  async function maybeVote() {
    const f = app.empire?.foes;
    if (voteAsked || !app.online || !f?.voteOpen || !(f.voteLeft > 3) || app.mode !== 'play') return;
    if ((f.voters || []).includes(app.seat)) { voteAsked = true; return; }      // (the host's New game choice is his vote)
    voteAsked = true;
    const v = await difficulty({ current: f.level ?? 2, mode: 'vote', left: f.voteLeft });
    if (v === undefined) return;
    const r = await app.vote?.(v);
    if (r && !r.ok) toast(r.reason, 'bad');
    else toast(v == null ? 'You did not vote.' : `Your vote: ${LV[v].name}.`, 'good', 3000);
  }

  // ---------------------------------------------------------------- the end of the game: who did what
  function summaryHtml(S, kind) {
    if (!S?.seats?.length) return '';
    const best = k => { let b = null; for (const s of S.seats) if (s[k] > 0 && (!b || s[k] > b[k])) b = s; return b; };
    const top = { boss: best('bossDmg'), kills: best('kills'), keep: best('keepKills') };
    const last = S.seats.find(s => s.lastBlow);
    const lines = [];
    if (kind === 'win' && last) lines.push(`<b>${esc(last.name)}</b> struck the last blow`);
    if (top.boss) lines.push(`<b>${esc(top.boss.name)}</b> dealt the Iron Regent the most (${short(top.boss.bossDmg)})`);
    if (top.keep) lines.push(`<b>${esc(top.keep.name)}</b> slew the most of the Keep's soldiers (${fmt(top.keep.keepKills)})`);
    if (top.kills && top.kills !== top.keep) lines.push(`<b>${esc(top.kills.name)}</b> slew the most foes (${fmt(top.kills.kills)})`);
    const heroName = c => app.heroes?.classes?.[c]?.name || 'Hero';
    return `<section class="cm-end-who" aria-label="Who did what">
      ${lines.length ? `<p class="cm-end-best">${lines.join(' · ')}</p>` : ''}
      <div class="cm-end-seats">${S.seats.map(s => `<article class="cm-end-seat${s.seat === app.seat ? ' cm-me' : ''}">
        <header><i class="cm-end-dot" style="background:${esc(s.team || '#888')}"></i><b>${esc(s.name)}</b>${s.seat === app.seat && !/^you$/i.test(s.name) ? '<small>you</small>' : ''}</header>
        <dl>
          ${s.empire ? `<div><dt>Empire</dt><dd>${esc(s.empire.ageName)}${s.empire.fallen ? ' · fallen' : ''}<small>${short(s.empire.people)} people · ${fmt(s.empire.buildings)} buildings</small></dd></div>` : ''}
          ${s.hero ? `<div><dt>${esc(heroName(s.hero.cls))}</dt><dd>Level ${fmt(s.hero.level)}<small>${s.hero.fallen ? 'fallen' : `${plural(s.hero.lives, 'life', 'lives')} left`}</small></dd></div>` : ''}
          <div><dt>Foes slain</dt><dd>${fmt(s.kills)}<small>${fmt(s.keepKills)} of the Keep's</small></dd></div>
          <div><dt>On the Iron Regent</dt><dd>${short(s.bossDmg)}<small>${s.lastBlow ? 'the last blow' : 'damage'}</small></dd></div>
          <div><dt>Lost</dt><dd>${fmt(s.lost)}<small>people and soldiers</small></dd></div>
          ${s.quests ? `<div><dt>Quests</dt><dd>${fmt(s.quests)}</dd></div>` : ''}
        </dl></article>`).join('')}</div></section>`;
  }

  return { difficulty, levelText, update, event, maybeVote, summaryHtml };
}
