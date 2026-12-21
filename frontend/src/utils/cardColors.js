// Couleur (teinte) de chaque carte module : calculée à partir de la clé "professorId|module".
// Même clé = même couleur sur tous les navigateurs, sans localStorage ni base de données.

// Teintes HSL choisies pour bien rendre en "verre" : émeraude, ciel, violet, rose, orange, ambre, turquoise, indigo, rouge, lime
export const CARD_HUES = [152, 200, 262, 330, 22, 46, 176, 226, 350, 100];

// Hash FNV-1a : stable d'une machine à l'autre
const hash = (text) => {
  let h = 0x811c9dc5;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h;
};

export const hueFor = (key) => CARD_HUES[hash(key.normalize('NFC').trim().toLowerCase()) % CARD_HUES.length];

// keys : ["professorId|module", ...] -> { "professorId|module": teinte }
export const assignCardHues = (keys) => Object.fromEntries(keys.map((key) => [key, hueFor(key)]));
