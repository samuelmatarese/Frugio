import type { Category } from './types';

// Category suggestion from the product name (Figma «06 · Manuell erfassen»: chip «vorgeschlagen»).
// Only a suggestion: the user can always change it. Whether an item is critical still follows from the
// chosen category by the fixed rule (Nr. 11), never from this list alone.
// ASSUMPTION: word stems for common Swiss supermarket products, Standard German and Swiss German.
const KEYWORDS: [Category, string[]][] = [
  ['readyMeals', ['pizza', 'lasagne', 'fertig', 'rest', 'sandwich', 'sushi', 'ravioli', 'menü', 'suppe']],
  ['meat', ['fleisch', 'hack', 'ghackets', 'poulet', 'huhn', 'hähnchen', 'rind', 'schwein', 'kalb', 'lamm', 'wurst', 'cervelat', 'schinken', 'speck', 'salami', 'bratwurst', 'steak', 'schnitzel', 'geschnetzeltes', 'trute']],
  ['fish', ['fisch', 'lachs', 'thon', 'thunfisch', 'forelle', 'egli', 'crevette', 'garnele', 'dorsch', 'kabeljau', 'muschel']],
  ['dairy', ['milch', 'joghurt', 'jogurt', 'käse', 'chäs', 'quark', 'rahm', 'butter', 'anke', 'mozzarella', 'feta', 'gruyère', 'emmentaler', 'mascarpone', 'ricotta', 'ei', 'eier', 'eili', 'skyr', 'kefir']],
  ['sauces', ['sauce', 'sosse', 'ketchup', 'senf', 'mayonnaise', 'mayo', 'pesto', 'dressing', 'chutney', 'konfitüre', 'confi']],
  ['drinks', ['wasser', 'mineral', 'saft', 'jus', 'bier', 'wein', 'cola', 'rivella', 'eistee', 'limonade', 'sirup']],
  ['vegetables', ['salat', 'tomate', 'rüebli', 'karotte', 'gurke', 'zucchetti', 'zucchini', 'peperoni', 'paprika', 'spinat', 'broccoli', 'brokkoli', 'kohl', 'lauch', 'zwiebel', 'zibele', 'kartoffel', 'härdöpfel', 'pilz', 'champignon', 'kürbis', 'aubergine', 'fenchel', 'sellerie', 'erbsen', 'bohnen', 'knoblauch']],
  ['fruit', ['apfel', 'äpfel', 'öpfel', 'birne', 'banane', 'orange', 'mandarine', 'zitrone', 'beere', 'traube', 'kirsche', 'pfirsich', 'aprikose', 'melone', 'ananas', 'kiwi', 'mango', 'zwetschge', 'pflaume']],
  ['other', ['brot', 'zopf', 'gipfeli', 'toast', 'spaghetti', 'teigwaren', 'pasta', 'hörnli', 'reis', 'mehl', 'zucker', 'müesli', 'flocken', 'schokolade', 'guetzli', 'kaffee', 'tee']],
];

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);

/**
 * Suggested category for a product name, or null if nothing matches.
 * Matches whole words and word endings («Rindshackfleisch» → meat, «Vollmilch» → dairy);
 * very short stems like «ei» only match whole words.
 */
export const suggestCategory = (name: string): Category | null => {
  const tokens = words(name);
  if (tokens.length === 0) return null;
  for (const [category, stems] of KEYWORDS) {
    for (const stem of stems) {
      const hit = tokens.some((t) =>
        stem.length <= 3 ? t === stem : t === stem || t.includes(stem),
      );
      if (hit) return category;
    }
  }
  return null;
};
