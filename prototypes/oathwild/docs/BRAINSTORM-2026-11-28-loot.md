# Oathwild — loot, death, tooltips round (reports #172-177, 2026-11-29 UTC)

Owner reports from live play, every point with the call made. Built the same session.

| # | Owner said | Call |
|---|---|---|
| 172a | "enemies don't drop enough gold or loot. we should not be so stingy with gear and gold" | Raise gold per kill roughly 4-6x for normal monsters (a level-1 kill ≈ 8-12 gold, scaling with level) and the chance of a gear piece from a normal kill to about 1 in 3; elites/bosses always drop gear. Check the economy with the shop prices (a kill-hour should buy a piece from the town shop). |
| 172b | "create loot tables" | One data file `data/loot-tables.json`: per monster family (beasts, bandits, goblins, undead, elementals, bosses) what they drop — gold range, gear chance, which gear kinds, materials/trophies — instead of one rule for everything. Beasts drop hides/meat + little gold; people drop gold + gear. |
| 172c | "rarity indicator chest and loot bags" | A loot bag / chest / corpse shows the colour of the best thing inside: a coloured glow + beam (white/green/blue/purple/orange as the item colours) and the same colour on the prompt. |
| 172d | "better ux for arena rewards" | Reported before the hand-in window went live (02:33 UTC). The new window is the shop-style icon grid; add the rarity colour to each reward cell and a rarity count line ("2 magic, 1 rare"). |
| 173 | "Remove gold penalty on death" | Removed. No gold is lost on death; the repair cost stays (owner said gold only). |
| 174 | "long press on an ability to open its full description, maybe in the spell book or class screen" | Long press (0.5 s) on an action-bar button (touch and mouse) opens the spell book on that spell with its full card. A short tap still casts. |
| 175 | "Add buyback with 100% refund until window is closed" | The sell side keeps a "Sold this visit" row; buying back costs exactly what you were paid. Cleared when the shop window closes. Replace the "no buy back" wording. |
| 176 | Item tooltips: "remove the item name, just show 'requires [plate armor]' and a way to select these words to see another tooltip of more details … Use this wiki-tag link system throughout … move the 'how the calculator works' section to only show if advanced tooltips are enabled" | A shared link system in tooltips: `[[term]]` in card text becomes a tappable word (dotted underline); tapping/hovering it opens a second small card from `data/glossary.json` (armour kinds, attributes, statuses, damage kinds, training). Requirement lines become "Requires [[Plate armour]]" with no item name. The "how it is worked out" section shows only with Settings → Advanced tooltips. |
| 177 | "It ain't worth killing regular monsters. 2 gold lol" | Same as 172a. |
