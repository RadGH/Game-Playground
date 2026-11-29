// Oathwild — linked words in card text (owner report #176, 2026-11-28: "a way to select these words to see another
// tooltip of more details … use this wiki-tag link system throughout to add dynamic information without cramming the
// screen"). Pure: the rules only MARK a word; the client draws it as a tappable word and opens its own small card
// (js/client/ui/terms.js reads data/glossary.json and the live rules for it).
//
//   term('prof:plate', 'Plate armour')   → '[[prof:plate|Plate armour]]'   (the label defaults to the id's last part)
//   plainTerms(text)                     → the text with every mark turned back into its label (toasts, short lines)
//   TERM_RE                              /\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g
//
// Ids: prof:<training> (data/proficiency.json names) · attr:<str|dex|con|int|wis|cha> · el:<element> ·
// rarity:<normal|magic|rare|legendary|unique|set> · status:<id> · a plain glossary id (block, durability, ilvl…).

export const TERM_RE = /\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g;

/** Mark `label` as the linked word for glossary id `id`. */
export function term(id, label = null) {
  const text = label ?? String(id).split(':').pop();
  return `[[${id}|${String(text).replace(/[[\]|]/g, '')}]]`;
}

/** The text with the marks taken out (the label stays). */
export const plainTerms = s => String(s ?? '').replace(TERM_RE, (_, id, label) => label ?? id.split(':').pop());
