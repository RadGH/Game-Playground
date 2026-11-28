# Oathwild — live reports #146-169 (brainstorm 2026-11-27 evening)

Every report the owner sent from the arena on 2026-11-27 (#146-169: 20 reports + 4 lag reports), what each means, and
Claude's call (overrule any). Written BEFORE building. Status: **planned** · **in progress** · **done**.
Checklist: `~/claude/agent/oathwild-reports-146-169-checklist.md`.

## A. Arena

| # | Report | What it means / call | Status |
|---|---|---|---|
| 147 | "reduce time between complete waves to 10s. Remove loot and gold during arena. End rewards only. No opening corpses" | `data/arena.json` `breather` 20 → **10**. Monsters killed during a match drop **nothing** (no gold, no items, no searchable body); the reward chest at the end is the only loot. The XP stays per kill. The match's gold that used to come off bodies is folded into the end chest so the total isn't cut. | planned |
| 150 | "bandit chief had no weapon, looks sad" | Every armed monster model holds its weapon: find why the chief's hand prop is missing (model without a hand bone name, or no weapon row) and give it one; add a check that every monster with an attack has a held weapon or is a natural attacker (beast, elemental). | planned |
| 161 | "you can search bodies that disappeared, should leave a bag behind you can loot" | Outside the arena: when a body fades out and still holds loot for someone, a **small loot bag** is left on the ground in its place (same container, same per-player shares) until it is emptied or the normal timer runs out. In the arena there's no body loot at all (#147). | planned |
| 163 | "enemies disappear before their death animation" | A dead monster stays until its death animation has fully played and the body has lain a moment, then fades. Find the timer that removes it early (likely the arena's wave cleanup or the despawn timer starting at the killing blow) and start the fade only after the animation length. | planned |
| 156 | "This white house has a lot of z fighting in the corner" (arena court, ~5.7, 148) | Two wall faces share the same plane where house-kit pieces meet at the corner. Fix in the house-kit placement (nudge the corner piece / trim overlap) so it holds for every house built that way, not just this one. | planned |

## B. Combat and spells

| # | Report | What it means / call | Status |
|---|---|---|---|
| 146 | "Charge goes through enemies, they should stay in front of my aim" | Charge stops at the **first enemy in its path** (a body-width short of it), hits it, and that enemy stays in front of you, not behind. Enemies at the sides of the path are knocked aside, never jumped over. | planned |
| 149 | "starter staff attack speed too fast" | Starting staff's swing / shot interval is raised to match the other starting weapons' damage-per-second (it should feel like a slow heavy staff); checked against `tools/sim-fights.mjs` so its damage per second does not change. | planned |
| 153 | "Teleport is actually a jump, and the jump doesn't land where I was aiming" | Teleport becomes a real **blink**: vanish at the start (a burst), appear at the aimed point (a burst), no arc. It lands exactly on the ground marker shown while aiming, clamped to its range and to walkable ground (never inside a wall). | planned |
| 155 | "Clicking attack or another spell should cancel teleport targeting mode" | Any aimed spell's targeting (not only Teleport) is cancelled by pressing attack or another spell; the other spell then starts as normal. | planned |
| 159 / 160 | "Shooting the druid's starting staff causes some effect to cover the entire screen … everything attacking … Might be a firefox only thing" | A post-process or a spell effect is blowing up to fill the screen on Firefox (both reports from Firefox). Reproduce in Firefox headless, find the effect (likely a sprite/particle with a size that Firefox reads differently, or the bloom pass on a NaN/huge value), fix at the cause. | planned |
| 162 | "Maybe make druid shapeshift forms come with an attack or two unique to them" | Each druid form gets **two** abilities of its own that replace the hotbar while in that form: e.g. Wolf — *Rend* (bleed bite, the auto-attack's bleed spender) and *Pounce* (leap to a target, short stun); Bear — *Maul* (big frontal swipe) and *Roar* (taunt + damage cut around you). Built through the tree source files (`tools/trees/druid.mjs`) so the sheet and tooltips stay right. | planned |
| 167 | "the druid 'grove wolf' pair stack up on each other and face the wrong way when attacking" | The two summoned wolves pick **different sides** of their target (spread round it) and always turn to face what they bite. | planned |
| 169 | "Make wolf form's bleed on the auto attack stack" | Wolf-form auto-attack bleed **stacks** (up to 5, each stack adds the bleed's damage, the timer refreshes); the stack count shows on the target's debuff icon. | planned |

## C. Levelling and class screens

| # | Report | What it means / call | Status |
|---|---|---|---|
| 148 | "Class skill tooltips have duplicated requirements like 'Zeal opens at cleric level 5' … below affixes and also at the bottom left corner" | Keep the requirement **once**, in the footer (bottom left, red while not met); remove the copy among the lines. | planned |
| 151 | "Level up button should not occupy control area. Make it add an alert count bubble to the menu button, with a highlight on the button to spend the points" | The big Level up button leaves the control area. The ☰ button gets a **count bubble** (points waiting: class pick + skill + attribute points); inside the menu, the button that spends them is highlighted with its own count. Built as one helper so talents / attributes / skills can use it too. | planned |
| 152 | "Do not require the user to spend attribute points when they level up. Treat them like skill points" | Level up = the class pick only. Attribute points are **banked** and spent any time on the character sheet (with the ☰ bubble from #151 reminding). | planned |
| 154 | "If you have a staff speciality from another class already, it should be unlocked but disabled so that you don't waste a point" | A training node (weapon / armour kind) you already own through **any** class shows as owned (ticked, can't be bought) in every other class's tree, with "Already known from Mage". | planned |
| 165 | "When viewing classes I want to see their future abilities too, I want to know which classes can learn scepters" | The class screen (creator and level-up pick) shows the **whole tree** of each class, every level, not only what's open now: abilities, passives and the weapon / armour trainings, greyed with the level they open at. Plus a line under each class: "Weapons: …  Armour: …" so "who can use scepters" is answered at a glance. | planned |
| 166 | "I respecced as lv2 bard and then put 1 pt mage and wanted 1 pt cleric but I can't confirm the cleric choice it is disabled" | A bug in the respec flow's multi-class rule: after re-picking levels, the third class pick is refused. Find the rule (probably counts the old classes as still taken, or a max-classes check off by one) and fix it; add a test: respec → bard, mage, cleric. | planned |

## D. Lag (#157, #158, #164, #168)

What the recorder caught: frame rate is fine between hiccups (167 fps, 6 ms median on a desktop), but the game freezes
for 1-5 s again and again. In #164 the freezes come every ~2 s at the arena's waiting court (~ -8, 108), each one adding
~5 textures and ~7 meshes, with the triangle count and draw calls climbing every time: something is **created over and
over and never cleaned up**. #164 also says "lag after zoning out of arena". A helper is tracking the cause; the fix
goes with a check in `tests/ui/lag-check.mjs`.

| # | Status |
|---|---|
| 157, 158, 164, 168 | in progress |
