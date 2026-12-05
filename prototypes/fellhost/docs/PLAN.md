# Fellhost — plan

**Pitch.** Raise a free company in the Fellmarches, a broken border-realm. Ride across a painted miniature map, hire
and train troops in its towns, and lead hundreds of them in field battles — fighting in the front rank yourself as an
Oathwild hero, throwing chain lightning through enemy lines. In the burnt north, dragons wake and sweep fire across
whole formations.

Genre mix (docs/genres): **action-RPG** leads the hero (third person, Oathwild class + abilities, dodge, mana);
**real-time strategy** leads the army in battle (quick orders, formations, unit counters); a **sandbox map** leads the
overworld (roaming parties, towns, time passes while you ride). Everything is original: names, setting, factions, art
(Tabard bodies + armour, Oathwild monsters, our kits). No third-party names.

## Owner answers (2026-12-04, before bed) — these win over anything below

1. **Battle size:** about **300 per side on phones at 60 fps** (≈600 soldiers on the field) is the phone target.
   Desktop goes higher (1,200–2,000).
2. **Hero control:** third person like Oathwild. You fight as your Oathwild class (abilities, chain lightning) and give
   quick orders (follow, hold, charge, form line) to your troops.
3. **Mounts and cavalry from the start:** the hero and cavalry troops ride horses (Fauna Kit `attachRider` /
   Oathwild's rider code); cavalry charges.
4. **Overworld:** a 3D painted, miniature-style map built with the Biome / Tree / House / Water kits; your party token
   moves across it and time passes while it does.
5. **Online from the start:** a shared overworld and battles with friends on an authoritative Node server like
   Oathwild's (rooms, snapshots, interest management); bots fill armies; solo still works offline or against the
   server. The battle sim is server-authoritative and deterministic where possible. Bandwidth stays low with 600
   soldiers: the server sends **group (formation) state + events** (orders, hits, deaths, burns), never per-soldier
   positions every tick; clients simulate the soldiers from the group orders.

## Decisions taken (owner asleep, "no more questions")

- Name **Fellhost** (slug `fellhost`). Setting: the Fellmarches. Factions (original): the free companies (you), the
  **Brackenwald reavers** (bandits), Oathwild's monster roster in the wilds (goblins, orcs, the dead, trolls, wolves),
  and the **dragons** of the Cinderfells (Ashfang and his brood). Town factions reuse Tabard's six faction liveries.
- Rules are **imported from Oathwild** (`js/rules/boot.js` → `bootRules`, `spellRow`, `monsterDef`, `combat.js`
  damage) — never copied. Fellhost keeps a small overlay (`data/overlay.json`) for things a mass battle needs that
  Oathwild's one-on-few rules don't have: **chain lightning arcs** (Oathwild's is a 3-pulse beam; in Fellhost the bolt
  forks from soldier to soldier, N arcs at a falloff), troop stats, morale.
- **Army rendering: three tiers from ONE troop-type definition** (`data/troops.json` → Tabard look + weapon):
  near = full Tabard skinned characters (≈24–40 nearest the camera), mid = GPU-instanced vertex-animation soldiers
  (one draw call per troop type), far = impostor cards rendered from the same mid mesh. Cross-faded by distance with a
  dither, so nothing pops. Details + numbers in `docs/ARMY-TECH.md`.
- **Battle sim** (`js/sim/battle.js`): pure, seeded, fixed step (20 Hz), no three.js. Units belong to **groups**
  (a formation: troop type, order, slot grid). Each tick a time slice of soldiers think (target pick, slot), all move
  (Crowd Kit-style separation via a spatial hash). Hits, deaths and burns are events. Same code in the page (solo) and
  the server (online).
- **Netcode (M1b):** server runs the battle sim; clients run the same sim from the same seed + the same order stream
  (lockstep-ish, with a group-state correction snapshot every 1 s and event lists every tick). If a client drifts,
  group snapshots pull its soldiers back smoothly. Overworld: server owns parties; interest management by map cell.

## Milestones

- **M0 — army render tech, measured** (this round): tech page `tech.html` with 200 / 600 / 1,200 / 2,000 soldiers,
  tier counts, frame times desktop + phone-sized page; fire breath + chain lightning hitting hundreds through the sim
  with per-instance burn / death states; shader warm-up before showing.
- **M1 — playable slice:** title (☰, What's new, bug report, credits, account pill), class pick, overworld (towns,
  roaming bandit + monster parties, time), recruit + troop tree (Militia → Spearman → Pikeman; Militia → Bowman →
  Longbowman; Militia → Rider → Lancer), field battle (hero on horse or foot, abilities incl. chain lightning, orders
  follow / hold / charge / form line), results (loot, wounded, xp), saves, touch + pad + keys, tests.
- **M1b — online:** Node server (rooms, overworld parties, battles with friends, bots fill), group-state netcode.
- **M2 — dragon boss:** a dragon flies over with a long telegraphed cone of fire across formations; troops panic,
  scatter, burn; you fight it with abilities and archers.
- **M3 —** castles / siege-lite, economy, companions, factions' politics, Dungeon Kit lairs.

## Genre staples carried in (docs/genres)

- RTS: orders obeyed and answered at once (marker + ring + short sound), unit counters (spears beat horse, horse beats
  bows, bows beat spears/militia in the open), skill in the fight (a hero and a well-used group beat a bigger crowd).
- Action-RPG: abilities are areas (lessons 80/81), dodge, mana, big readable spell looks; enemy variety floor ≥ 3
  kinds per battle (bandits: foot, bows, riders; monsters: goblin packs, orcs, the dead, trolls).
- Later (not M1): sieges, fog of war, campaigns with story, online ranking.
