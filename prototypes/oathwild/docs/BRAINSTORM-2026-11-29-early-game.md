# Oathwild — early game round (reports #178-186 + owner answers, 2026-11-29)

Owner: "I haven't got very far into the game and you are worried about balancing high end game. Focus on below level 10."
His saves (live, 2026-11-29): Ivo Brackwater lv 6 (warrior 3 / cleric 2 / paladin 1, arena 3 of 8 won, open world: only
"Wanted: Rook Varrow" started, not done); magey lv 6 (mage/shaman/stormcaller, 5 of 5 arena wins, still the starting Flame
Staff); Thirsty lv 2, Liesel Crane lv 2. So the real levels to tune are 1-8, and the arena is how he levelled.

Also answered today: Larkford's landmarks → House Kit versions; a House Kit culture per town; Meshy enemies in Ashfield
and the Catacombs; own bark per tree species. Champion tuning (Kesta, Aldis) dropped — end game.

| # | Owner said | Call | Helper |
|---|---|---|---|
| 178 | z fighting on this bridge in a few rectangular patterns on the ground (x -193, z -1) | Find the overlapping flat pieces at that bridge (road / ground patches under the deck); lift or cut them so no two surfaces share a height; check every bridge. | towns |
| 179 | farm is still cut off from the road, and a tent inside the farm isn't right (x -314, z -139) | A path from the farm gate to the nearest road (and a gap in the fence there); the tent becomes a farm shed / hay store from the kit. Check every farm. | towns |
| 180 | goblin shaman shoots arrows? | Casters shoot a spell bolt, not an arrow: the shaman's attack uses a spell missile (its element's colour) and a cast clip. Check every caster monster. | monsters |
| 181 | can't open the talent tree on mobile, the button just closes the menu | Fix the menu button on touch; a walk step that opens talents from the ☰ menu on phone. | trees |
| 182 | The game could use some single story houses | One-storey house types in House Kit (cottage, long house, workshop), mixed into every town (about a third of houses). | towns |
| 183 | this premade building looks terrible, unsymmetrical, has holes. Just remove it, our procedural buildings will suffice (x -281, z 17) | Owner: this is the landmark question already answered: replace every premade building with House Kit versions, symmetrical and without holes. Every improvement goes INTO the House Kit as a reusable, documented piece (owner: "continue improving the town kit because it is reusable in other games"); Oathwild only passes data. | towns |
| 184 | Wraith knight too strong. Lv 6 vs lv 8 and I'm reduced to like 2 damage a hit. Unfair, too far | Soften the level-gap rule: each level above you costs a small, capped share of your damage (about −8% a level, at most −25%) instead of crushing it; the Wraith Knight's numbers checked against a lv 6 hero. Test: a lv 6 hero vs a lv 8 monster still deals at least ~75% damage. | trees |
| 185 | Rook Varrow, entry level quest, is guarded by a lv 8 wraith guard boss | The quest's camp matches the quest's level; the wraith guard is moved away from that path or lowered. Test: every quest's targets and anything within its area are within 2 levels of the quest. | trees |
| 186 | Add the arena to the starting town so it's no longer a separate game mode, just an alternate way to level. Improve quests and combat outside the arena because right now the arena is significantly better | The arena becomes a building in Larkford (gate + board), entered from any world; the separate "arena world" choice goes (old arena worlds still load, progress kept on the character). Open world catches up: experience per hour from questing and killing at levels 1-8 measured against the arena with a sim, and raised until questing is at least as good (quest xp + gold, kill xp, more early quests along the roads); arena xp trimmed only if still far ahead. | trees |

## Later the same day (#187-189 + one in chat)

| # | Owner said | Call | Who |
|---|---|---|---|
| 187 | Paladins should have sceptre options too | Paladin tree: Sceptre Training (level 1) and Sceptre Mastery (level 3, +25% spell power with a sceptre: their holy spells). Sceptres use Wisdom, a Paladin main attribute. | me — 04d3d08b |
| 188 | Quest icons over the NPC head, not in front of the name (MVP style) | A big gold ! (quest to pick up) / ? (to hand in) floats and bobs over the head; seen from 60 m (the name only within 22 m). tests/ui/quest-marks.mjs. | me |
| 189 | Camera tuner: height 1.15, look-down 0.4, look up -1.2, zoom 1.5-12 | Taken as the defaults; look-up range widened to -1.5 since -1.2 was the slider's end. | me — 04d3d08b |
| chat | 1h spear: walking arm forward is fine, but it snaps backward at the end of the loop | Tabard's pole grip bent the elbow about forearm × forward, which flips when the jog swings the arm out front (39° in a frame). Now about the body's side axis: same as empty-handed (8.8°). avatar-3d/tabard/tests/qa-pole-walk.mjs. | me — 03c6a5bd |
